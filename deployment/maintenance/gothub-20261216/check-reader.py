#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Exercise the actual GotHub image with a synthetic repository and raw file.

Only the throwaway --network none container gets fixture host mappings and
a test trust anchor. No public socket, live GitHub access or Docker pull.
"""
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time


def run(*args, timeout=15):
    return subprocess.check_output(args, timeout=timeout, text=True).strip()


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def check(ip, folder, original_net):
    # The unmodified Go transport checks for a globally routable destination.
    # Simulate the operator's own public address exclusively on sandbox lo.
    require(os.readlink('/proc/self/ns/net') != original_net, 'host network')
    require([name for _, name in socket.if_nameindex()] == ['lo'], 'external interface')
    run('ip', 'addr', 'add', ip + '/32', 'dev', 'lo')
    repo = '/fixture/reader'
    payload = {'codeViewRepoRoute': {
        'overview': {'overviewFiles': [{'tabName': 'README', 'richText': '<p>READERNOTE</p>'}]},
        'tree': {'items': [{'name': 'demo.txt', 'path': 'demo.txt', 'contentType': 'file'}]}},
        'codeViewLayoutRoute': {'repo': {'defaultBranch': 'main'}}}
    html = ('<div data-selector="repos-split-pane-content"><p class="f4">READERDESC</p></div>'
            '<react-app><script type="application/json" data-target="react-app.embeddedData">'
            + json.dumps({'payload': payload}) + '</script></react-app>')
    fixtures = {('github.com', repo): (200, 'text/html', html),
                ('github.com', '/fixture/absent'): (404, 'text/plain', 'Missing'),
                ('raw.githubusercontent.com', repo + '/main/demo.txt'): (200, 'text/plain', 'READERFILE')}
    seen = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            key = self.headers.get('Host'), self.path
            seen.append(key)
            status, kind, body = fixtures.get(key, (404, 'text/plain', 'Unexpected route'))
            self.send_response(status)
            self.send_header('Content-Type', kind)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body.encode('ascii'))

        def log_message(self, *_):
            pass

    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(folder / 'fixture.pem', folder / 'key.pem')
    with ThreadingHTTPServer((ip, 443), Handler) as server:
        server.socket = ctx.wrap_socket(server.socket, server_side=True)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            for path, code, markers in [(repo, 200, ['READERDESC', 'READERNOTE', 'demo.txt']),
                                        (repo + '/blob/main/demo.txt', 200, ['READERFILE']),
                                        ('/fixture/absent', 404, ['not found'])]:
                conn = http.client.HTTPConnection('127.0.0.1', 3000, timeout=10)
                try:
                    conn.request('GET', path, headers={'Host': 'gothub.utilibre.org'})
                    response = conn.getresponse()
                    body = response.read(262144).decode('utf-8')
                    require(response.status == code, f'{path} returned {response.status}')
                    for marker in markers:
                        require(marker in body, f'{path} missing {marker}')
                finally:
                    conn.close()
            require(set(seen) == set(fixtures) and len(seen) <= 5, 'unexpected fixture coverage')
        finally:
            server.shutdown()


def trial(image, address):
    require(re.fullmatch('sha256:[a-f0-9]{64}', image), 'immutable image ID required')
    ip = ipaddress.IPv4Address(address)
    require(ip.is_global and not ip.is_multicast, 'expected a public IPv4 address to simulate')
    scratch = Path(os.environ['TMPDIR']).resolve()
    require(Path('/var/tmp/codex') in scratch.parents, 'use a task directory under /var/tmp/codex')
    with tempfile.TemporaryDirectory(dir=scratch) as name:
        folder = Path(name)
        cert = folder / 'fixture.pem'
        run('openssl', 'req', '-new', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
            '-nodes', '-days', '1', '-subj', '/CN=Fixture', '-addext',
            'subjectAltName=DNS:github.com,DNS:raw.githubusercontent.com',
            '-keyout', str(folder / 'key.pem'), '-out', str(cert))
        cert.chmod(0o644)
        cid = run('docker', 'run', '-d', '--pull=never', '--network=none', '--read-only',
                  '--cap-drop=ALL', '--security-opt=no-new-privileges', '--pids-limit=64',
                  '--memory=256m', '--cpus=1', '--log-driver=none',
                  '--add-host=github.com:' + address, '--add-host=raw.githubusercontent.com:' + address,
                  '-v', str(cert) + ':/fixture.pem:ro', '-e', 'SSL_CERT_FILE=/fixture.pem',
                  '-e', 'GOTHUB_SETUP_COMPLETE=true', '-e', 'GOTHUB_PROXYING_ENABLED=true', image)
        require(re.fullmatch('[a-f0-9]{64}', cid), 'invalid fixture ID')
        try:
            time.sleep(1)
            state, = json.loads(run('docker', 'inspect', cid))
            require(state['Image'] == image and state['State']['Running'] and
                    state['HostConfig']['NetworkMode'] == 'none', 'unexpected fixture')
            run('nsenter', '-t', str(state['State']['Pid']), '-n', sys.executable, '-I',
                str(Path(__file__).resolve()), '--inside', address, name,
                os.readlink('/proc/self/ns/net'), timeout=40)
        finally:
            run('docker', 'rm', '-f', cid)
    print(json.dumps(dict(image=image, repository=True, file=True, missing=True,
                          network='none', script=hashlib.sha256(Path(__file__).read_bytes()).hexdigest())))


if __name__ == '__main__':
    if len(sys.argv) == 5 and sys.argv[1] == '--inside':
        check(sys.argv[2], Path(sys.argv[3]), sys.argv[4])
    elif len(sys.argv) == 3:
        trial(*sys.argv[1:])
    else:
        raise SystemExit('Expected IMAGE_ID SIMULATED_OPERATOR_IPV4')
