"""Small offline tests. The historical 62 MiB source offer is an optional separate trial."""
import hashlib
import io
import importlib.util
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('notice_review', Path(__file__).parents[1] / 'keyoxide-notices.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)


class KeyoxideNotices(unittest.TestCase):
    def setUp(self):
        self.items = json.loads(review.verified('deployment/keyoxide/notice-evidence.json', review.EVIDENCE))

    def test_exact_package_only(self):
        self.assertEqual(len(self.items), 22)
        for name, item in self.items.items():
            declared = {'license': item['license'], 'version': item['version']}
            lock = {'version': item['version'], 'integrity': item['integrity']}
            self.assertEqual(review.supplement(name, declared, lock, {name: item}), item)
            for changed in [{'version': '0.0.0-other'}, {'license': 'different'}, {'integrity': 'wrong'}]:
                with self.assertRaises(ValueError):
                    review.supplement(name, declared, lock | changed, {name: item})
            with self.assertRaises(ValueError):
                review.supplement(name, declared | {'license': 'unknown'}, lock, {name: item})

    def test_aggregate_terms(self):
        self.assertEqual(self.items['bytesish']['license'], '(Apache-2.0 AND MIT)')
        self.assertIn('Paul Miller', self.items['@nicolo-ribaudo/chokidar-2']['credit'])
        terms = '\n'.join(self.items['tr46']['dataTerms']) + '\n'
        self.assertEqual(terms.encode(), (review.ROOT / 'LICENSES/Unicode-3.0.txt').read_bytes())
        self.assertIn('Permission is hereby granted', review.verified('LICENSES/MIT.txt', review.MIT).decode())
        self.assertIn('Apache License', review.verified('LICENSES/Apache-2.0.txt', review.APACHE).decode())

    def test_stage_preserves_members_and_is_repeatable(self):
        notice = b'Supplemental terms\n'
        with tempfile.TemporaryDirectory() as work:
            root = Path(work).resolve()
            source = root / 'original.tar.gz'
            with tarfile.open(source, 'w:gz') as tar:
                entry = tarfile.TarInfo('app/LICENSE')
                entry.size = 4
                entry.mode = 0o644
                tar.addfile(entry, io.BytesIO(b'text'))
                link = tarfile.TarInfo('app/COPYING')
                link.type, link.linkname = tarfile.SYMTYPE, 'LICENSE'
                tar.addfile(link)
            original = source.read_bytes()
            with (patch.object(review, 'SOURCE', hashlib.sha256(original).hexdigest()),
                  patch.object(review, 'SCRATCH', root), patch.object(review, 'os') as os):
                os.geteuid.return_value = 65534
                first = review.stage(source, root / 'one', notice)
                self.assertEqual(first, review.stage(source, root / 'two', notice))
                with self.assertRaises(ValueError):
                    review.stage(source, root / 'one', b'replacement')
            self.assertEqual(original, source.read_bytes())
            output = root / 'one' / 'utilibre-source.tar.gz'
            self.assertEqual(first, hashlib.sha256(output.read_bytes()).hexdigest())
            self.assertEqual(output.read_bytes(), (root / 'two' / output.name).read_bytes())
            self.assertEqual((output.parent / 'SUPPLEMENTAL-NOTICES.txt').read_bytes(), notice)
            with tarfile.open(output) as tar:
                self.assertEqual(tar.getnames(), ['app/LICENSE', 'app/COPYING', review.NOTICE])
                self.assertEqual(tar.extractfile('app/LICENSE').read(), b'text')
                self.assertEqual(tar.getmember('app/LICENSE').mode, 0o644)
                self.assertTrue(tar.getmember('app/COPYING').issym())
                self.assertEqual(tar.getmember('app/COPYING').linkname, 'LICENSE')
                self.assertEqual(tar.extractfile(review.NOTICE).read(), notice)

    def test_reject_unreviewed_archive_before_staging(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            source = root / 'different.tar.gz'
            source.write_bytes(b'wrong version')
            before = hashlib.sha256(source.read_bytes()).digest()
            with self.assertRaises(ValueError):
                review.report(source, root / 'out')
            self.assertEqual(hashlib.sha256(source.read_bytes()).digest(), before)
            self.assertFalse((root / 'out').exists())


if __name__ == '__main__':
    unittest.main()
