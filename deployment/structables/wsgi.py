"""Deployment policy around the complete upstream Flask application."""
import base64
import fcntl
import hashlib
import logging
import os
import re
from pathlib import Path
from time import monotonic, sleep
from urllib.parse import parse_qs, urlsplit

import nh3
from flask import abort, request, send_from_directory
from markupsafe import Markup
from structables.main import app
from structables.safe_http import validate_url
from structables.utils.data import maybe_update_data

logging.disable(logging.CRITICAL)
app.config.update(MAX_CONTENT_LENGTH=4096, MAX_FORM_MEMORY_SIZE=4096)


def clean_attribute(tag, attr, value):
    if tag == 'img' and attr == 'src':
        # Only the existing, validated media endpoint can supply article images.
        parts = urlsplit(value)
        if parts.scheme or parts.netloc or parts.path != '/proxy/':
            return None
        urls = parse_qs(parts.query).get('url', [])
        if len(urls) != 1:
            return None
        try:
            validate_url(urls[0])
        except ValueError:
            return None
        except OSError:
            return None
    return value


@app.template_filter('clean_html')
def clean_html(value):
    return Markup(nh3.clean(str(value), url_schemes={'http', 'https'},
                           attribute_filter=clean_attribute, link_rel='noopener noreferrer'))


base = Path(app.root_path, 'templates/base.html').read_text()
hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"
          for s in re.findall(r'<script>(.*?)</script>', base, flags=re.S)]
CSP = ("default-src 'none'; script-src " + ' '.join(hashes or ["'none'"]) + "; "
       "style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; "
       "connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; "
       "form-action 'self'; frame-ancestors 'none'")


def reader_slot():
    # Two upstream readers across all sync workers, including worker recycling.
    # Empty files on the container's private tmpfs. The kernel drops the lock
    # even if Gunicorn kills a worker mid-stream. Never unlink a live inode.
    for index in range(2):
        fd = os.open(f'/tmp/structables-reader-{index}',
                     os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        handle = os.fdopen(fd, 'rb+')
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return handle
        except BlockingIOError:
            handle.close()
        except OSError:
            handle.close()
            raise
    return None


DOCUMENTS = ('route_article', 'route_member')
# Each worker is synchronous. After a full wait, shed sustained overload
# quickly so the third worker can keep serving health and other local routes.
next_document_wait = 0.0


def acquire_reader():
    global next_document_wait
    if 'utilibre.reader' in request.environ:
        return
    slot = reader_slot()
    if slot is None:
        now = monotonic()
        document = request.endpoint in DOCUMENTS
        if request.endpoint == 'route_proxy' or (document and now >= next_document_wait):
            deadline = now + 0.1
            for _ in range(5):
                remaining = deadline - monotonic()
                if remaining <= 0:
                    break
                sleep(min(0.02, remaining))
                slot = reader_slot()
                if slot is not None:
                    break
            if slot is None and document:
                next_document_wait = monotonic() + 1
    if slot is None:
        abort(app.response_class(
            'Reader busy. Please retry in five seconds.\n'
            'El lector está ocupado. Probá de nuevo en cinco segundos.\n',
            status=503, mimetype='text/plain',
            headers={'Retry-After': '5', 'Cache-Control': 'no-store'}))
    request.environ['utilibre.reader'] = slot


app.extensions['acquire_reader'] = acquire_reader


@app.before_request
def request_boundary():
    search_post = request.method == 'POST' and request.path == '/search'
    if request.method not in ('GET', 'HEAD') and not search_post:
        abort(405)
    if len(request.full_path) > 2048 or (request.content_length and not search_post):
        abort(413)
    if search_post and (request.mimetype != 'application/x-www-form-urlencoded'
                        or set(request.form) - {'q'} or len(request.form.get('q', '')) > 256):
        abort(400)
    if request.path.startswith(('/cron', '/iframe')):
        abort(404)
    if request.endpoint in (None, 'health', 'source', 'static', 'privacypolicy'):
        return
    # Single-document routes can answer from the worker's existing JSON
    # cache. The transport takes the slot on a miss, before any network I/O.
    if request.endpoint in (*DOCUMENTS, 'route_channel_redirect'):
        return
    acquire_reader()
    # The homepage already refreshes this list. Other consumers may be
    # visited first, without a homepage visit or an import-time request.
    if request.endpoint in ('route_projects', 'route_circuits', 'route_workshop',
                            'route_craft', 'route_design', 'route_cooking',
                            'route_living', 'route_outside', 'route_teachers'):
        maybe_update_data(app)


def bounded_reader(environ, start_response):
    response = None
    try:
        response = flask_wsgi(environ, start_response)
        for chunk in response:
            yield chunk
    finally:
        try:
            if hasattr(response, 'close'):
                response.close()
        finally:
            slot = environ.pop('utilibre.reader', None)
            if slot is not None:
                slot.close()


flask_wsgi = app.wsgi_app
app.wsgi_app = bounded_reader


@app.after_request
def response_boundary(response):
    response.headers['Content-Security-Policy'] = CSP
    response.headers['Referrer-Policy'] = 'no-referrer'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Robots-Tag'] = 'noindex, nofollow'
    response.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'
    if request.path == '/proxy/':
        response.headers['Content-Security-Policy'] = "default-src 'none'; sandbox"
        if response.mimetype not in ('image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'):
            response.headers['Content-Disposition'] = 'attachment'
            response.headers['Content-Type'] = 'application/octet-stream'
    elif not request.path.startswith('/static/'):
        response.headers['Cache-Control'] = 'no-store'
    return response


@app.get('/healthz')
def health():
    return 'ok\n', 200, {'Content-Type': 'text/plain'}


@app.get('/utilibre-source/<path:name>')
def source(name):
    if name not in ('structables-utilibre.tar.gz',):
        abort(404)
    return send_from_directory('/source', name, as_attachment=True)
