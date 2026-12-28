# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Check the exact local gateway image on loopback with fictional enclosures only."""
import base64
import http.client
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

HERE = Path(__file__).resolve().parent
RASTER = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8A"
    "AQUBAScY42YAAAAASUVORK5CYII=")
NOTE = b"<title>Fictional newsletter</title>"
NAMES = ("note.html", "note.HTM", "note.xhtml", "note.svg", "note.pdf", "note.xml",
         "note.js", "note.css", "note.woff2", "note.png.html", "note", "note.txt")
PICTURES = {"png": "png", "PNG": "png", "jpg": "jpeg", "jpeg": "jpeg",
            "webp": "webp", "avif": "avif", "gif": "gif"}


def get(path, method="GET", headers=None):
    con = http.client.HTTPConnection("127.0.0.1", 8080, timeout=3)
    try:
        con.request(method, path, headers={"Host": "newsletters.utilibre.org", **(headers or {})})
        response = con.getresponse()
        return response.status, response.headers, response.read()
    finally:
        con.close()


class Attachments(unittest.TestCase):
    def protected(self, headers):
        for name, value in {
            "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
            "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store",
        }.items():
            self.assertEqual(headers.get_all(name), [value])
        policy = headers.get_all("Content-Security-Policy")
        self.assertEqual(len(policy), 1)
        self.assertEqual({s.strip() for s in policy[0].split(";")},
                         {"sandbox", "default-src 'none'", "base-uri 'none'",
                          "form-action 'none'", "frame-ancestors 'none'"})

    def test_downloads(self):
        for filename in (*NAMES, "note%2ehtml", "note.html?name=picture.png"):
            with self.subTest(filename=filename):
                status, headers, body = get("/files/fixture/" + filename)
                self.assertEqual((status, body), (200, NOTE))
                self.assertEqual(headers.get_all("Content-Type"), ["application/octet-stream"])
                self.assertEqual(headers.get_all("Content-Disposition"), ["attachment"])
                self.protected(headers)

    def test_inline_type_and_bytes(self):
        for ext, mime in PICTURES.items():
            with self.subTest(ext=ext):
                status, headers, body = get("/files/fixture/photo." + ext)
                self.assertEqual((status, body), (200, RASTER if mime == "png" else NOTE))
                self.assertEqual(headers.get_all("Content-Type"), ["image/" + mime])
                self.assertEqual(headers.get_all("Content-Disposition"), ["inline"])
                self.protected(headers)

    def test_head_and_range(self):
        for method, extra, status, expected in (("HEAD", {}, 200, b""),
                                               ("GET", {"Range": "bytes=0-4"}, 206, NOTE[:5])):
            code, headers, body = get("/files/fixture/note.html", method, extra)
            self.assertEqual((code, body), (status, expected))
            self.assertEqual(headers.get_all("Content-Disposition"), ["attachment"])
            self.assertEqual(headers.get_all("Content-Type"), ["application/octet-stream"])
            self.protected(headers)

    def test_no_fallback(self):
        for name in ("missing.js", "missing.html", "symlink.html", ""):
            with self.subTest(name=name):
                status, headers, _ = get("/files/fixture/" + name)
                self.assertIn(status, (403, 404))
                self.protected(headers)

    def test_application_asset(self):
        status, headers, body = get("/fixture.css")
        self.assertEqual((status, body), (200, b"body{}"))
        self.assertEqual(headers["Content-Type"], "text/css")
        self.assertEqual(headers["Cache-Control"], "public, max-age=86400")
        self.assertIsNone(headers["Content-Disposition"])


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True, timeout=30).strip()


def run():
    import yaml
    tag = yaml.safe_load((HERE / "compose.yaml").read_text())["services"]["gateway"]["image"]
    image = docker("image", "inspect", "-f", "{{.Id}}", tag)
    with tempfile.TemporaryDirectory(dir=os.environ["TMPDIR"]) as tmp:
        base = Path(tmp)
        files = base / "files" / "fixture"
        files.mkdir(parents=True)
        for directory in (files.parent, files):
            directory.chmod(0o755)
        for name in NAMES:
            (files / name).write_bytes(NOTE)
        for ext, mime in PICTURES.items():
            (files / ("photo." + ext)).write_bytes(RASTER if mime == "png" else NOTE)
        for path in files.iterdir():
            path.chmod(0o644)
        (files / "symlink.html").symlink_to("note.html")
        assets = base / "assets"
        assets.mkdir()
        assets.chmod(0o755)
        (assets / "fixture.css").write_bytes(b"body{}")
        (assets / "fixture.css").chmod(0o644)
        conf = base / "nginx.conf"
        conf.write_bytes((HERE / "nginx.conf").read_bytes())
        conf.chmod(0o644)
        cid = docker("run", "-d", "--rm", "--pull=never", "--network=none", "--read-only",
                     "--cap-drop=ALL", "--user=101:101", "--security-opt=no-new-privileges",
                     "--cpus=0.25", "--memory=64m", "--pids-limit=64", "--log-driver=none",
                     "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=8m,mode=1777",
                     "-v", f"{conf}:/etc/nginx/nginx.conf:ro", "-v", f"{assets}:/assets:ro",
                     "-v", f"{files.parent}:/files:ro", "--entrypoint=nginx", image, "-g", "daemon off;")
        try:
            docker("exec", cid, "nginx", "-t")
            pid = docker("inspect", "-f", "{{.State.Pid}}", cid)
            subprocess.run(["nsenter", "--target", pid, "--net", "--", sys.executable,
                            "-IB", __file__, "--probe"], check=True, timeout=45)
        finally:
            docker("stop", "-t", "2", cid)


if __name__ == "__main__":
    if sys.argv[1:] == ["--probe"]:
        for attempt in range(30):
            try:
                get("/fixture.css")
                break
            except ConnectionRefusedError:
                time.sleep(0.1)
        unittest.main(argv=[__file__])
    else:
        run()
