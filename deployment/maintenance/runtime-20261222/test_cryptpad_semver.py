# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import hashlib
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import cryptpad_semver as recipe


class CryptPadInputs(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.source = self.root / 'src'
        self.source.mkdir()
        self.output = self.root / 'out'

    def test_only_selected_package_changes(self):
        other = {'version': '2.0.0'}
        original = {'node_modules/semver': {'version': '7.8.5', 'license': 'ISC'},
                    'node_modules/other': other}
        data = json.dumps({'lockfileVersion': 3, 'packages': original})
        after = json.loads(recipe.update_lock(data, 'sha512-test'))['packages']
        self.assertEqual(after['node_modules/other'], other)
        self.assertEqual(after['node_modules/semver'],
                         dict(license='ISC', version='7.8.6', integrity='sha512-test', resolved=recipe.URL))
        with self.assertRaises(ValueError):
            recipe.update_lock(data.replace('7.8.5', '8.0.0'), 'sha512-test')

    def test_no_writes_to_source_or_from_bad_archive(self):
        bad = self.root / 'bad'
        bad.write_bytes(b'wrong')
        with self.assertRaisesRegex(ValueError, 'outside'):
            recipe.prepare(self.source, bad, self.source / 'out')
        with self.assertRaisesRegex(ValueError, 'Unexpected input'):
            recipe.prepare(self.source, bad, self.output)
        self.assertFalse(self.output.exists())

    def test_archive_members_cannot_escape(self):
        for path, kind in [('package/../other', tarfile.REGTYPE), ('/file', tarfile.REGTYPE),
                           ('package/link', tarfile.SYMTYPE), ('package/link', tarfile.LNKTYPE)]:
            data = io.BytesIO()
            with tarfile.open(fileobj=data, mode='w:gz') as tar:
                item = tarfile.TarInfo(path)
                item.type = kind
                tar.addfile(item)
            with self.subTest(path=path, kind=kind), self.assertRaises(ValueError):
                recipe.unpack(data.getvalue(), self.output)
        self.assertFalse((self.root / 'other').exists())

    def test_failed_unpack_removes_only_new_staging_directory(self):
        archive = self.root / 'invalid'
        archive.write_bytes(b'not an archive')
        with patch.object(recipe, 'ARCHIVE', hashlib.sha256(archive.read_bytes()).hexdigest()), \
                patch.object(recipe, 'LOCKS', {}):
            with self.assertRaises(tarfile.ReadError):
                recipe.prepare(self.source, archive, self.output)
            self.assertFalse(self.output.exists())
            self.output.mkdir()
            with self.assertRaises(FileExistsError):
                recipe.prepare(self.source, archive, self.output)
            self.assertTrue(self.output.is_dir())
