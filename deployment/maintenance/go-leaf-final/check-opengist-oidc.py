# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run the retained Opengist upgrade behind its gateway in an offline worker.

Uses the synthetic authorization-code fixture pattern from check-oauth.py.
Only the reviewed, unpacked binaries and a new disposable database are used.
"""
import argparse
import base64
import hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import subprocess
import tempfile
import threading
import time
from urllib.parse import parse_qs, urlencode, urlsplit

from cryptography.hazmat.primitives.asymmetric import rsa
import jwt
import requests

HERE = Path(__file__).resolve().parent
CONFIG = HERE.parents[1] / 'community/opengist'
ISSUER = 'http://127.0.0.1:8765'
BASE = 'http://127.0.0.1:8080'
CALLBACK = BASE + '/oauth/openid-connect/callback'
CLIENT = 'utilibre-opengist'


def issuer():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
    jwk.update(kid='fixture', use='sig', alg='RS256')
    pending = {}
    counts = {'logins': 0, 'pkce': 0}
    claims = {'sub': 'fictional-reader', 'email': 'reader@example.invalid', 'groups': [],
              'email_verified': True, 'name': 'Fictional Reader', 'preferred_username': 'fixture-reader'}

    class LocalIdentity(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def reply(self, body):
            raw = json.dumps(body).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self):
            path = urlsplit(self.path)
            if path.path == '/.well-known/openid-configuration':
                self.reply({'issuer': ISSUER, 'authorization_endpoint': ISSUER + '/authorize',
                            'token_endpoint': ISSUER + '/token', 'jwks_uri': ISSUER + '/keys',
                            'userinfo_endpoint': ISSUER + '/userinfo', 'response_types_supported': ['code'],
                            'subject_types_supported': ['public'], 'id_token_signing_alg_values_supported': ['RS256']})
            elif path.path == '/keys':
                self.reply({'keys': [jwk]})
            elif path.path == '/userinfo':
                self.reply(claims)
            elif path.path == '/authorize':
                q = parse_qs(path.query)
                assert q['redirect_uri'] == [CALLBACK] and q['client_id'] == [CLIENT]
                assert set(q['scope'][0].split()) == {'openid', 'email', 'profile', 'groups'}
                assert q['code_challenge_method'] == ['S256'] and counts['logins'] < 3
                code = secrets.token_urlsafe(24)
                pending[code] = (q.get('nonce', [''])[0], q['code_challenge'][0])
                counts['logins'] += 1
                self.send_response(302)
                self.send_header('Location', CALLBACK + '?' + urlencode({'code': code, 'state': q['state'][0]}))
                self.end_headers()
            else:
                self.send_error(404)

        def do_POST(self):
            size = int(self.headers['Content-Length'])
            assert self.path == '/token' and 0 < size <= 4096
            body = parse_qs(self.rfile.read(size).decode())
            nonce, challenge = pending.pop(body['code'][0])
            digest = hashlib.sha256(body['code_verifier'][0].encode()).digest()
            assert base64.urlsafe_b64encode(digest).rstrip(b'=').decode() == challenge
            counts['pkce'] += 1
            now = int(time.time())
            token = jwt.encode(dict(claims, iss=ISSUER, aud=CLIENT, iat=now, exp=now+120, nonce=nonce),
                               key, algorithm='RS256', headers={'kid': 'fixture'})
            self.reply({'access_token': secrets.token_urlsafe(24), 'token_type': 'Bearer',
                        'expires_in': 120, 'id_token': token})

    return HTTPServer(('127.0.0.1', 8765), LocalIdentity), counts


def checked(file, digest):
    assert file.is_file() and not file.is_symlink()
    with file.open('rb') as f:
        assert hashlib.file_digest(f, 'sha256').hexdigest() == digest, file.name
    return file.resolve()


def stop(proc):
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=5)
        raise


def ready(proc, base):
    with requests.Session() as session:
        session.trust_env = False
        for _ in range(60):
            assert proc.poll() is None, 'fixture process exited'
            try:
                r = session.get(base + '/healthcheck', timeout=2, allow_redirects=False)
                if r.status_code == 200 and r.json()['database'] == 'ok':
                    return
            except requests.RequestException:
                pass
            time.sleep(.25)
    raise RuntimeError('Fixture did not become ready')


def run(home, account_cleanup):
    old = checked(Path('old-unpacked/rootfs/app/opengist/opengist'),
                  'de701fc72ee48002916e7b1678ec3569a796b5c1e3c8d729bcef8882bd33c2b7')
    expected = ('9d45f4903635d958678b5b3078429660da37b4b72c43b4a7a6cce3b562393c6c'
                if account_cleanup else
                'b65fe213831ddfab436cfdc26147ab8bb0be72ce03e5ba5d8015d33babe95e35')
    new = checked(Path('multi-unpacked/rootfs/app/opengist/opengist'), expected)
    gw = Path('gateway-unpacked/rootfs').resolve()
    ld = checked(gw / 'lib/ld-musl-x86_64.so.1', '095b047c631447e4fa50401fa7ffce01f678587040d65ba18c574981dc630de5')
    nginx = checked(gw / 'usr/sbin/nginx', '38def96541864f39bb345f5485c318e5a12254a21c914496d674a81d38742895')
    mime = checked(gw / 'etc/nginx/mime.types', '6f95d1d7d75e3c072907d845622a69d23110d1266c16ff122b3109b8b21f3ae9')
    config = checked(CONFIG / 'config.yml', '532487b369494f62d726e61ba47ebb50d63101ffc0153fd771858a7f3493408c')
    proxy = checked(CONFIG / 'nginx.conf', 'ad09bdf084daf6ef4ce92216d449a1f6a2c77c73ba3e73243e8f380f770585a0')
    conf = home / 'nginx.conf'
    conf.write_text(proxy.read_text().replace('/etc/nginx/mime.types', str(mime))
                    .replace('/dev/stderr', 'stderr').replace('/tmp/', str(home) + '/').replace('http://opengist:', 'http://127.0.0.1:'))
    env = dict(PATH=os.environ['PATH'], HOME=str(home), TMPDIR=str(home), OG_OPENGIST_HOME=str(home),
               OG_EXTERNAL_URL=BASE, OG_HTTP_HOST='127.0.0.1', OG_SECRET_KEY=secrets.token_hex(32),
               OG_OIDC_SECRET=secrets.token_hex(32), OG_OIDC_DISCOVERY_URL=ISSUER+'/.well-known/openid-configuration')
    server, counts = issuer()
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    results = []
    try:
        # Seed the empty SQLite database, then apply the site's native form and privacy settings.
        seed = subprocess.Popen([old, '--config', config], cwd=home, env=env, stdout=subprocess.DEVNULL)
        try:
            ready(seed, 'http://127.0.0.1:6157')
        finally:
            stop(seed)
        database = home / 'opengist.db'
        assert database.is_file()
        policy = {'disable-gravatar': '1', 'disable-login-form': '1', 'disable-signup': '0',
                  'require-login': '0', 'allow-gists-without-login': '0'}
        with sqlite3.connect(database) as db:
            for name, value in policy.items():
                assert db.execute('update admin_settings set value=? where key=?', (value, name)).rowcount == 1
        db.close()
        gateway = subprocess.Popen([ld, '--library-path', f'{gw}/lib:{gw}/usr/lib', nginx,
                                    '-c', conf, '-p', home, '-g', 'daemon off;', '-e', 'stderr'],
                                   cwd=home, stdout=subprocess.DEVNULL)
        try:
            for binary, phase in [(old, 'enroll'), (new, 'return')]:
                app = subprocess.Popen([binary, '--config', config], cwd=home, env=env, stdout=subprocess.DEVNULL)
                try:
                    ready(app, 'http://127.0.0.1:6157')
                    ready(gateway, BASE)
                    output = subprocess.check_output(['node', HERE / 'check-opengist-oidc.mjs', phase],
                                                     timeout=60, text=True)
                    results.append(json.loads(output))
                finally:
                    stop(app)
        finally:
            stop(gateway)
        with sqlite3.connect(database) as db:
            assert db.execute('pragma integrity_check').fetchall() == [('ok',)]
            assert db.execute('select username, is_admin from users').fetchall() == [('fixture-reader', 0)]
            assert dict(db.execute('select key, value from admin_settings')) == policy
        db.close()
        assert counts == {'logins': 3, 'pkce': 3}
        assert results[1]['unlink'] == [{'method': 'POST', 'status': 302}]
        print(json.dumps({'passed': True, 'binarySha256': expected, 'syntheticOidc': counts, 'browser': results,
                          'onlyLoginRetainedAfterUnlink': True,
                          'sqliteIntegrity': True, 'oneNonAdminAccount': True, 'policyPreserved': True}))
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


if __name__ == '__main__':
    if not __debug__ or os.geteuid() == 0 or Path('/var/run/docker.sock').exists():
        raise SystemExit('Requires unprivileged, isolated worker with assertions')
    if [name for _, name in socket.if_nameindex()] != ['lo']:
        raise SystemExit('Requires loopback only')
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument('--account-cleanup', action='store_true')
    options = parser.parse_args()
    with tempfile.TemporaryDirectory(dir='/var/tmp/codex') as temp:
        run(Path(temp), options.account_cleanup)
