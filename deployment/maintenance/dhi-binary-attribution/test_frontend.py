# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Filesystem-only tests. No Docker or running service required."""
import hashlib
import tempfile
import unittest
from pathlib import Path

from frontend import LIBRARIES, installed_file, measure, resident


class FrontendProof(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.directory = self.root / 'lib'
        self.directory.mkdir()
        self.payload = {'files': {}, 'links': {'/lib/alias': 'libc.so.6'}}
        for lib in sorted(LIBRARIES):
            data = lib.encode()
            (self.directory / lib).write_bytes(data)
            self.payload['files']['/lib/' + lib] = hashlib.sha256(data).hexdigest()
        (self.directory / 'alias').symlink_to('libc.so.6')
        self.identities = measure(self.root, self.payload)
        self.maps = [f'1-2 r-xp 0 {major:x}:{minor:x} {inode} {path}'
                     for path, (major, minor, inode) in self.identities.items()]

    def test_requires_full_process_mapping(self):
        resident('\n'.join(self.maps * 2), self.identities)
        for lines in (self.maps[:-1], [self.maps[0] + ' (deleted)', *self.maps],
                      [self.maps[0].replace('/lib/', '/other/'), *self.maps]):
            with self.assertRaises(ValueError):
                resident('\n'.join(lines), self.identities)

    def test_replaced_library_with_same_bytes_is_not_the_mapped_inode(self):
        file = self.directory / 'libc.so.6'
        file.rename(self.directory / 'old')
        file.write_bytes(b'libc.so.6')
        with self.assertRaises(ValueError):
            resident('\n'.join(self.maps), measure(self.root, self.payload))

    def test_changed_file_or_link(self):
        file = self.directory / 'libc.so.6'
        file.write_bytes(b'wrong')
        with self.assertRaises(ValueError):
            measure(self.root, self.payload)
        file.write_bytes(b'libc.so.6')
        link = self.directory / 'alias'
        link.unlink()
        link.symlink_to('libssl.so.3')
        with self.assertRaises(ValueError):
            measure(self.root, self.payload)

    def test_unsafe_path_and_indirect_directory(self):
        self.directory.rename(self.root / 'relocated')
        self.directory.symlink_to('relocated')
        for path in ('/lib/libc.so.6', '/dir/../lib', 'lib/libc.so.6'):
            with self.assertRaises(ValueError):
                installed_file(self.root, path)


class VersionPairs(unittest.TestCase):
    def setUp(self):
        from frontend import SPEC, verified_pins
        self.proof = dict(image=SPEC['image'], packages=verified_pins(True))
        name = 'libsqlite3-0'
        pin = self.proof['packages'][name]
        self.old = dict(package=name, containers=[SPEC['role']], scope='runtime-image',
                        artifact=SPEC['image'], id='fixture', installed=pin['stale'],
                        status='needs-review')
        self.active = dict(self.old, installed=pin['actual'])
        self.identify(self.old)
        self.identify(self.active)

    @staticmethod
    def identify(row):
        fields = ('artifact', 'id', 'package', 'installed')
        row['key'] = hashlib.sha256('\n'.join(row[field] for field in fields).encode()).hexdigest()

    def test_both_versions_remain_open(self):
        from frontend import version_pairs
        self.assertEqual(version_pairs([self.active, self.old], self.proof),
                         [{'obsolete': self.old['key'], 'current': self.active['key']}])
        self.assertEqual(self.active['status'], 'needs-review')
        self.assertEqual(self.old['status'], 'needs-review')

    def test_no_pair_for_different_or_missing_current_finding(self):
        from frontend import version_pairs
        for change in (dict(id='other'), dict(artifact='other'), dict(status='not-rechecked')):
            row = dict(self.active, **change)
            self.identify(row)
            self.assertFalse(version_pairs([self.old, row], self.proof))

    def test_invalid_key_or_status_cannot_support_a_pair(self):
        from frontend import version_pairs
        with self.assertRaises(ValueError):
            version_pairs([self.old, dict(self.active, key='invalid')], self.proof)
        self.assertFalse(version_pairs([self.old, dict(self.active, status='stale')], self.proof))

    def test_ambiguity_fails_closed(self):
        from frontend import version_pairs
        for row in (self.old, dict(self.active, key='old'), dict(self.active, containers=['other'])):
            with self.assertRaises(ValueError):
                version_pairs([self.old, row], self.proof)


if __name__ == '__main__':
    unittest.main()
