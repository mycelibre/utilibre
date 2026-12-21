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


if __name__ == '__main__':
    unittest.main()
