"""Offline checks for the maintenance-only Restic archive."""
from pathlib import Path
import importlib.util
import json
import os
import secrets
import shutil
import subprocess
import tempfile
import time
import unittest

spec = importlib.util.spec_from_file_location('history', Path(__file__).with_name('archive-maintenance-history.py'))
job = importlib.util.module_from_spec(spec)
spec.loader.exec_module(job)


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.history = self.root / 'receipts'
        self.scratch = self.root / 'scratch'
        self.scratch.mkdir()
        self.current = self.root / 'security-decisions.json'
        self.current.write_text('current')
        self.past = self.root / 'security-decisions.pre-rescan-20261001b.json'
        self.past.write_text('original')
        self.past.chmod(0o600)
        os.utime(self.past, (1, 1))
        self.now = max(time.time(), 1800000000)

    def plan(self):
        return job.select(self.root, self.history, self.now, os.getuid())

    def test_only_old_superseded_files(self):
        (self.root / 'security-token.pre-rescan-20261001.json').write_text('excluded')
        self.assertEqual(list(self.plan()), [self.past])
        os.utime(self.past, (self.now - 3600,) * 2)
        self.assertFalse(self.plan())
        os.utime(self.past, (1, 1))
        self.current.unlink()
        self.assertFalse(self.plan())

    def test_reject_links(self):
        self.past.unlink()
        self.past.symlink_to(self.current)
        with self.assertRaises(ValueError):
            self.plan()
        self.past.unlink()
        os.link(self.current, self.past)
        with self.assertRaises(ValueError):
            self.plan()

    def test_failed_checks_keep_originals(self):
        def corrupt(args, scratch):
            if args[0] == 'backup':
                return json.dumps(dict(message_type='summary', snapshot_id='a'*64, total_files_processed=1))
            self.assertIn('--verify', args)
            copy = scratch / 'verify' / self.past.relative_to('/')
            copy.parent.mkdir(parents=True)
            copy.write_text('tampered')
            shutil.copystat(self.past, copy)

        for fake in (corrupt, lambda *_: '{}'):
            with tempfile.TemporaryDirectory(dir=self.scratch) as dest, self.assertRaises(ValueError):
                job.archive(self.plan(), self.history, Path(dest), os.getuid(), fake)
            self.assertFalse(self.history.exists())
            self.assertEqual(self.past.read_text(), 'original')

    @unittest.skipUnless(shutil.which('restic'), 'Restic required for the local encrypted round trip')
    def test_real_restic(self):
        # No production wrapper, environment, keys or network.
        env = dict(PATH=os.environ['PATH'], HOME=str(self.root), TMPDIR=str(self.scratch),
                   RESTIC_PASSWORD=secrets.token_hex(24))
        def local(args, scratch):
            return subprocess.check_output(['restic', '--no-cache', '-r', str(self.root / 'local'), *args],
                                           timeout=60, env=env)

        local(['init'], self.scratch)
        job.archive(self.plan(), self.history, self.scratch, os.getuid(), local)
        self.assertEqual(self.past.read_text(), 'original')
        self.assertEqual(self.current.read_text(), 'current')
        self.assertFalse(self.plan())
        self.past.write_text('different')
        os.utime(self.past, (1, 1))
        with self.assertRaises(ValueError):
            self.plan()


if __name__ == '__main__':
    unittest.main()
