# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Synthetic archive checks. Never contact an upstream repository."""
import base64
import hashlib
from importlib.util import module_from_spec, spec_from_file_location
import io
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

spec = spec_from_file_location("css_prepare", Path(__file__).with_name("prepare.py"))
recipe = module_from_spec(spec)
spec.loader.exec_module(recipe)


class OfflineReplay(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.cache = self.root / "css-what-6.2.2.tgz"
        with tarfile.open(self.cache, "w:gz") as archive:
            item = tarfile.TarInfo("package/example")
            item.size = 2
            archive.addfile(item, io.BytesIO(b"ok"))
        data = self.cache.read_bytes()
        self.record = {
            "sha256": hashlib.sha256(data).hexdigest(),
            "integrity": "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode(),
        }
        for guard in (patch.dict(recipe.pins, upstream={"6.2.2": self.record}),
                      patch.object(recipe, "fetch", side_effect=AssertionError("network"))):
            guard.start()
            self.addCleanup(guard.stop)

    def invoke(self):
        with patch.object(sys, "argv", ["prepare.py", str(self.root / "out"), "--offline-legacy",
                                        str(self.root), "--compiler", "compiler"]):
            recipe.main()

    def test_isolated_archive_only(self):
        with patch.object(recipe, "make_legacy") as build, patch.object(recipe, "make_rsshub") as other:
            self.invoke()
            build.assert_called_once()
            other.assert_not_called()
            self.assertEqual((self.root / "out/registry/6.2.2/package/example").read_bytes(), b"ok")
            with self.assertRaises(FileExistsError):
                self.invoke()

    def test_missing_does_not_download(self):
        self.cache.unlink()
        with self.assertRaises(FileNotFoundError):
            self.invoke()

    def test_wrong_digest_prevents_extraction(self):
        self.record["sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "Unexpected package"):
            self.invoke()
        self.assertEqual(list((self.root / "out/registry").iterdir()), [])

    def test_wrong_integrity_is_rejected(self):
        self.record["integrity"] = "sha512-mismatch"
        with self.assertRaisesRegex(ValueError, "Unexpected package"):
            self.invoke()


if __name__ == "__main__":
    unittest.main()
