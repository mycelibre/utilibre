# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run with python3 -B -m unittest discover -s deployment/maintenance/runtime-20261222."""

import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from prepare import prepare


class OfflineInputs(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.pool = Path(temp.name)
        self.output = self.pool / "context"
        self.package = self.pool / "noble-example.deb"
        self.package.write_bytes(b"fixture")
        self.sha = hashlib.sha256(b"fixture").hexdigest()
        self.entry = {"suite": "noble", "packages": {"example": {
            "Size": "7", "SHA256": self.sha, "Architecture": "amd64", "Version": "1.2"
        }}}

    def run_prepare(self):
        prepare(self.entry, self.pool, self.output)

    @patch("prepare.subprocess.check_output", side_effect=["example", "1.2", "amd64"])
    def test_exact_inputs_only(self, check):
        (self.pool / "noble-unrelated.deb").write_bytes(b"unrelated")
        self.run_prepare()
        contents = self.output / "packages"
        self.assertEqual(sorted(p.name for p in contents.iterdir()), ["SHA256SUMS", "example.deb"])
        self.assertEqual((contents / "SHA256SUMS").read_text(), f"{self.sha}  example.deb\n")
        self.assertEqual(check.call_count, 3)
        with self.assertRaises(FileExistsError):
            self.run_prepare()

    @patch("prepare.subprocess.check_output")
    def test_corruption_stops_before_package_inspection(self, check):
        self.package.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "Archive mismatch"):
            self.run_prepare()
        check.assert_not_called()
        self.assertFalse(self.output.exists())

    @patch("prepare.subprocess.check_output", side_effect=["example", "1.2", "arm64"])
    def test_wrong_architecture(self, _check):
        with self.assertRaisesRegex(ValueError, "Architecture mismatch"):
            self.run_prepare()
        self.assertFalse(self.output.exists())

    def test_indirect_input(self):
        original = self.package.rename(self.pool / "other.deb")
        self.package.symlink_to(original)
        with self.assertRaisesRegex(ValueError, "regular file"):
            self.run_prepare()
        self.assertFalse(self.output.exists())

    def test_invalid_key(self):
        packages = self.entry["packages"]
        packages["../example"] = packages.pop("example")
        with self.assertRaisesRegex(ValueError, "Invalid package name"):
            self.run_prepare()
        self.assertFalse(self.output.exists())
