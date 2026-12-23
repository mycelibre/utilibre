# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from check_rebuild import BINARIES, INPUTS, VENDOR, compare


class RebuildEvidence(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.tree = Path(directory.name)
        self.rebuilt = self.tree / 'rebuilt'
        self.deployed = self.tree / 'deployed'
        for file in (self.rebuilt, self.deployed):
            file.write_bytes(b'output')
        fixes = {}
        for name in INPUTS:
            path = self.tree / VENDOR / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(name.encode())
            fixes[name] = sha256(name.encode()).hexdigest()
        self.enterContext(patch.dict(INPUTS, fixes))
        self.enterContext(patch.dict(BINARIES, caddy=sha256(b'output').hexdigest()))

    def check(self, target='caddy'):
        return compare(target, self.tree, self.rebuilt, self.deployed)

    def test_hashes_grant_no_approval(self):
        result = self.check()
        self.assertEqual(result['vendorSha256'], INPUTS)
        self.assertEqual(result['deployedSha256'], result['rebuiltSha256'])
        self.assertFalse(result['releaseApproval'])
        self.assertFalse(result['reviewApproval'])

    def test_each_input_matters(self):
        for name in INPUTS:
            with self.subTest(name=name):
                path = self.tree / VENDOR / name
                path.write_bytes(b'changed')
                with self.assertRaisesRegex(ValueError, 'mismatch'):
                    self.check()
                path.write_bytes(name.encode())

    def test_wrong_target_or_changed_output(self):
        with self.assertRaisesRegex(ValueError, 'mismatch'):
            self.check('wakapi')
        for path in (self.rebuilt, self.deployed):
            with self.subTest(path=path):
                path.write_bytes(b'changed')
                with self.assertRaisesRegex(ValueError, 'mismatch'):
                    self.check()
                path.write_bytes(b'output')

    def test_aliases_are_rejected(self):
        self.deployed.unlink()
        self.deployed.hardlink_to(self.rebuilt)
        with self.assertRaisesRegex(ValueError, 'separate'):
            self.check()
        self.deployed.unlink()
        self.deployed.symlink_to(self.rebuilt)
        with self.assertRaises(ValueError):
            self.check()
