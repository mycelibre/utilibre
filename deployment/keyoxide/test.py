"""Loopback-only mock providers. Run in an unprivileged empty network namespace."""
import gzip
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time

if not __debug__ or os.getuid() == 0 or [name for _, name in socket.if_nameindex()] != ["lo"]:
    raise SystemExit("Require unprivileged, unoptimized Python and loopback only")
if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] not in ("--browser", "--attached")):
    raise SystemExit("Usage: test.py OUT [--browser | --attached]")
browser = sys.argv[2:] == ["--browser"]
attached = sys.argv[2:] == ["--attached"]
assert socket.gethostbyname("gateway") == "127.0.0.1"
out = Path(sys.argv[1]).resolve()
assert out.is_relative_to("/var/tmp/codex")
source = out / "utilibre-source.tar.gz"
key_fixture = (out / "app/node_modules/doipjs/test/openpgp.test.js").read_text()
armored = re.search(r"const pubKeyPlaintext = `([^`]+)`", key_fixture)[1].encode()
fpr = "3637202523e7c1309ab79e99ef2dc5827b445f4b"
# Synthetic public fixture. Its self-certification contains two GitHub Gist
# claims (IDs a*32 and b*32) and one unsupported DNS claim for example.org.
browser_fpr = "b2874c44a87489a4b3bb9ba82abdc2ca3a62589d"
browser_key = b"""-----BEGIN PGP PUBLIC KEY BLOCK-----

xjMEZ0unABYJKwYBBAHaRw8BAQdAkZyXzfsr+91ralf5q9wtsrkTgYJTGV8x
vujWM5MuR0nNIVV0aWxpYnJlIHRlc3QgPHByb29mQGV4YW1wbGUub3JnPsLA
sgQQFgoBJAWCZ0unAAQLCQcICZAqvcLKOmJYnVkUgAAAAAAQAEBwcm9vZkBh
cmlhZG5lLmlkaHR0cHM6Ly9naXN0LmdpdGh1Yi5jb20vRXhhbXBsZS9hYWFh
YWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYVkUgAAAAAAQAEBwcm9vZkBh
cmlhZG5lLmlkaHR0cHM6Ly9naXN0LmdpdGh1Yi5jb20vRXhhbXBsZS9iYmJi
YmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYjEUgAAAAAAQABhwcm9vZkBh
cmlhZG5lLmlkZG5zOmV4YW1wbGUub3JnP3R5cGU9VFhUAxUICgQWAAIBAhkB
ApsDAh4BFiEEsodMRKh0iaSzu5uoKr3CyjpiWJ0AAKKiAP451FNTQcs+zoxR
/t9ifnjCoWKc3ai93Q4xD5nEBQQIEAD9FhM29zWBW1CKAz9bUuqU6S1iITN8
EqHorCe1Uv05VAM=
=MpY+
-----END PGP PUBLIC KEY BLOCK-----
"""
requests = []


class Provider(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        requests.append(self.path)
        assert not any(h in self.headers for h in ("Authorization", "Cookie", "Referer", "X-Forwarded-For"))
        self.send_response(200)
        if self.path.startswith("/gists/"):
            self.send_header("Content-Type", "application/json")
            match = browser_fpr if browser and self.path == "/gists/" + "a"*32 else fpr
            body = json.dumps({"files": {"proof.md": {"content": "openpgp4fpr:" + match},
                                         "openpgp.md": {"content": "partial", "truncated": True},
                                         "other.txt": {"content": "omitted"}},
                               "owner": "omitted"}).encode()
            if self.path == "/gists/" + "f"*32:
                body += b" " * (262145 - len(body))
        else:
            body = browser_key if browser else armored
        self.end_headers()
        self.wfile.write(body)


def get(path, status=200, method="GET"):
    conn = http.client.HTTPConnection("127.0.0.1", 8080, timeout=9)
    try:
        conn.request(method, path, headers={"Cookie": "example=fixture", "Referer": "https://example.org/"})
        response = conn.getresponse()
        assert response.status == status, (path, response.status, status)
        assert "no-store" in response.getheader("Cache-Control", "")
        assert "connect-src 'self'" in response.getheader("Content-Security-Policy", "")
        if method == "HEAD":
            return int(response.getheader("Content-Length"))
        return response.read()
    finally:
        conn.close()


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify_source():
    recipe = Path(__file__).resolve().parent
    files = set("limited-providers.patch prepare.sh README.md compose.yaml test.py browser.cjs Caddyfile.snippet nginx.conf Dockerfile".split())
    integration = out / "source/integration"
    assert {file.name for file in integration.iterdir()} == files
    for file in files:
        assert sha256(integration / file) == sha256(recipe / file), file
    assert sha256(out / "source/upstream.tar.gz") == "51e73826f242da485d831fd99ed94207038dd81b7c916071175ff6ba75d8aad5"
    assert sha256(out / "app/package-lock.json") == "f7e6a34f4d3b91013be72a768549d314f651cc2b1c6f104eb6e6237627636e42"
    for file in (out / "runtime").rglob("*"):
        if file.is_file():
            assert sha256(file) == sha256(out / "app" / file.relative_to(out / "runtime")), file
    for file in ("Dockerfile", "nginx.conf"):
        assert sha256(out / file) == sha256(integration / file)
    for copied in (source, out / "nginx.conf"):
        assert copied.stat().st_mode & 0o777 == 0o644, copied
    with gzip.open(source, "rb") as stream:
        packed = hashlib.file_digest(stream, "sha256").digest()
    # Compare every member and its metadata without extracting another copy.
    command = ["tar", "--sort=name", "--mtime=@0", "--owner=0", "--group=0",
               "--numeric-owner", "-cf", "-", "source", "app"]
    with subprocess.Popen(command, cwd=out, stdout=subprocess.PIPE) as archive:
        assert hashlib.file_digest(archive.stdout, "sha256").digest() == packed
        assert archive.wait(timeout=5) == 0
    print("PASS · source tree, dependencies, integration, runtime and archive agree")


def run_browser():
    verify_source()
    subprocess.run(["node", Path(__file__).with_name("browser.cjs"), browser_fpr, sha256(source)],
                   check=True, timeout=85)
    expected = ["/vks/v1/by-fingerprint/" + browser_fpr.upper(),
                "/gists/" + "a"*32, "/gists/" + "b"*32]
    assert sorted(requests) == sorted(expected * 2), requests


def run():
    assert get("/utilibre-source.tar.gz", method="HEAD") == source.stat().st_size
    home = get("/").decode()
    assert "Huella pública" in home and "/utilibre-source.tar.gz" in home
    script = get("/static/main.js")
    assert b"PLACEHOLDER__PROXY_HOSTNAME" not in script and b"127.0.0.1:8080" in script
    get("/sig", 405, "POST")
    get("/api/3/get/dns", 404)
    get("/utilibre-gist/" + "a"*32, 404)
    get("/gist/" + "a"*32, 404)
    get("/hkp/short", 404)
    get("/api/3/get/http?url=other", 400)
    assert not requests
    profile = get("/hkp/" + fpr).decode()
    assert requests == ["/vks/v1/by-fingerprint/" + fpr.upper()], requests
    assert "openpgp4fpr:" + fpr in profile and "test@doip.rocks" in profile
    assert b"test@doip.rocks" not in get("/hkp/" + "a" * 40)
    gist = "/api/3/get/http?url=https%3A%2F%2Fapi.github.com%2Fgists%2F" + "a" * 32 + "&format=json"
    get(gist + "&other=1", 400)
    subprocess.run(["node", "--input-type=module", "-e", """
        import { Claim } from 'doipjs'
        import assert from 'node:assert/strict'
        const proxy = { policy: 'always', hostname: '127.0.0.1:8080', scheme: 'http' }
        for (const [fpr, valid] of [[process.argv[1], true], ['b'.repeat(40), false]]) {
          const claim = new Claim('https://gist.github.com/Example/' + 'a'.repeat(32), 'openpgp4fpr:' + fpr)
          claim.match()
          await claim.verify({ proxy })
          assert.equal(claim.status >= 200 && claim.status < 300, valid)
        }
    """, fpr], check=True, timeout=12, cwd=out / "app", env={"PATH": os.environ["PATH"]})
    assert json.loads(get(gist)) == {"files": {"proof.md": {"content": "openpgp4fpr:" + fpr}}}
    assert requests[-1] == "/gists/" + "a"*32
    get(gist.replace("a"*32, "f"*32), 502)
    assert requests[-1] == "/gists/" + "f"*32
    get(gist, 429)
    assert len(requests) == 6
    print("PASS · source, bilingual disclosure, real public-key parsing, mismatched key, scoped mock Gist and rate limit")


with tempfile.TemporaryDirectory(dir=out) as folder, HTTPServer(("127.0.0.1", 8801), Provider) as provider:
    threading.Thread(target=provider.serve_forever, daemon=True).start()
    conf = (out / "nginx.conf").read_text()
    assert conf.count("proxy_pass https://") == 2 and "proxy_ssl_verify on" in conf
    if attached:
        # A fresh pair of containers already shares this loopback-only namespace.
        # The gateway must direct both provider routes to the local HTTP fixture.
        try:
            verify_source()
            run()
            assert hashlib.sha256(get("/utilibre-source.tar.gz")).hexdigest() == sha256(source)
            print("PASS · attached container pair and simulated providers")
        finally:
            provider.shutdown()
        raise SystemExit(0)
    conf = conf.replace("/run/nginx", folder).replace("/srv/utilibre-source.tar.gz", str(source))
    conf = conf.replace("http://app:3000", "http://127.0.0.1:3000")
    for host in ("keys.openpgp.org", "api.github.com"):
        conf = conf.replace("https://" + host + "/", "http://127.0.0.1:8801/")
    conf = conf.replace("listen 808", "listen 127.0.0.1:808")
    config = Path(folder, "nginx.conf")
    config.write_text(conf)
    env = dict(PATH=os.environ["PATH"], NODE_ENV="production", ENABLE_PROXY_MODULE="false",
               DOMAIN="127.0.0.1:8080", SCHEME="http", PROXY_HOSTNAME="127.0.0.1:8080", PROXY_SCHEME="http",
               COMMIT_BRANCH="5.1.0", COMMIT_SHA="3f51dc5c8cd53af0a3f123856620fad3c02c07fb")
    procs = []
    try:
        procs.append(subprocess.Popen(["node", "dist/index.js"], env=env, cwd=out/"runtime"))
        procs.append(subprocess.Popen(["nginx", "-e", "stderr", "-p", folder, "-g", "daemon off;", "-c", config]))
        for _ in range(50):
            try:
                with socket.create_connection(("127.0.0.1", 3000), timeout=1):
                    break
            except OSError:
                time.sleep(0.1)
        assert all(p.poll() is None for p in procs)
        if browser:
            run_browser()
        else:
            run()
    finally:
        for p in reversed(procs):
            p.terminate()
            p.wait(timeout=5)
        provider.shutdown()
