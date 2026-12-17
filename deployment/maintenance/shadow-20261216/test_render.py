"""Apply the Penpot startup patch only to a disposable copy. Never start nginx."""
import hashlib
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = Path("deployment/expanded/penpot-nginx-start.sh")
BASE = "5938f97fa24dc7f9c9b04e48349a88587f62a3ad2ea9507e48007f92257e9d4c"
PATCHED = "e8ba6d0c5d0964157a12a0fc170657c0d6dfac7a6b313f293a673bf7528eae92"
ENV = {"PATH": "/usr/bin:/bin", "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null"}


class PenpotRender(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.script = self.root / SCRIPT
        self.script.parent.mkdir(parents=True)
        shutil.copyfile(HERE.parents[2] / SCRIPT, self.script)
        # A future release may already have the exact fix. Rebuild the
        # baseline only inside the fixture before checking both directions.
        if hashlib.sha256(self.script.read_bytes()).hexdigest() == PATCHED:
            self.patch("--reverse", "--check")
            self.patch("--reverse")
        self.assertEqual(hashlib.sha256(self.script.read_bytes()).hexdigest(), BASE)
        self.patch("--check")
        self.patch()
        self.assertEqual(hashlib.sha256(self.script.read_bytes()).hexdigest(), PATCHED)
        subprocess.run(["sh", "-n", self.script], env=ENV, check=True, timeout=5)
        self.app = self.root / "app"
        (self.app / "js").mkdir(parents=True)
        (self.app / "version.txt").write_text("2.19.5\n")
        (self.app / "render.html").write_text('<script src="./js/config-render.js?version=2.19.5"></script>')
        self.config = self.app / "js/config-render.js"

    def patch(self, *args):
        subprocess.run(["git", "apply", *args, HERE / "penpot-render.patch"],
                       cwd=self.root, env=ENV, check=True, timeout=5)

    def render(self):
        body = self.script.read_text().split("app=/var/www/app\n", 1)[1]
        snippet, separator, _ = body.partition("config=/etc/nginx/nginx.conf\n")
        self.assertTrue(separator)
        subprocess.run(["sh", "-eu", "-c", "app=$1\n" + snippet, "fixture", self.app],
                       cwd=self.root, env=ENV, check=True, timeout=5)

    def test_create_once_and_reverse_patch(self):
        self.render()
        self.assertEqual(self.config.read_text(),
                         'var penpotFlags = "disable-telemetry disable-google-fonts-provider";\n')
        before = self.config.stat()
        self.render()
        self.assertEqual(self.config.stat().st_mtime_ns, before.st_mtime_ns)
        self.assertEqual(self.config.stat().st_ino, before.st_ino)
        self.patch("--reverse", "--check")
        self.patch("--reverse")
        self.assertEqual(hashlib.sha256(self.script.read_bytes()).hexdigest(), BASE)

    def test_preserve_existing_config_and_dangling_link(self):
        self.config.write_text("custom")
        self.render()
        self.assertEqual(self.config.read_text(), "custom")
        self.config.unlink()
        dest = self.root / "other"
        self.config.symlink_to(dest)
        self.render()
        self.assertTrue(self.config.is_symlink())
        self.assertFalse(dest.exists())

    def test_skip_other_version_or_absent_reference(self):
        (self.app / "version.txt").write_text("2.19.6")
        self.render()
        self.assertFalse(self.config.exists())
        (self.app / "version.txt").write_text("2.19.5")
        (self.app / "render.html").write_text("<html></html>")
        self.render()
        self.assertFalse(self.config.exists())
