# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from shared_plan import plan, HERE


class SharedPlan(unittest.TestCase):
    def setUp(self):
        self.pins = json.loads((HERE / 'inputs.json').read_bytes())
        self.runtime = json.loads((HERE.parent / 'runtime-20261222/inputs.json').read_bytes())

    def test_build_once_but_keep_separate_targets(self):
        batch = plan(self.pins, self.runtime)
        self.assertEqual(len(batch['images']), 18)
        self.assertEqual(len(batch['packages']), 4)
        self.assertEqual(sum(len(x['consumers']) for x in batch['packages'].values()), 19)
        self.assertEqual({k for k,x in batch['images'].items() if x['prerequisite']},
                         {'community-uptime-kuma','records-grist'})
        self.assertFalse(batch['authorizesRelease'])
        self.assertFalse(batch['archivesChecked'])

    def test_prior_update_must_match_parent(self):
        self.runtime['images']['records-grist']['imageId'] = 'sha256:' + '0'*64
        with self.assertRaises(ValueError):
            plan(self.pins, self.runtime)

    def test_promotion_preserves_dependency_and_missing_evidence_stops_the_plan(self):
        role = 'community-uptime-kuma'
        row = self.runtime['images'][role]
        for state in ('staged', 'released'):
            row['status'] = state
            entry = plan(self.pins, self.runtime)['images'][role]
            self.assertEqual(entry['prerequisite'], row['imageId'])
            self.assertEqual(entry['original'], row['base'])
        row['semverLayer']['candidateConfig'] = 'sha256:' + '0'*64
        with self.assertRaises(ValueError):
            plan(self.pins, self.runtime)
        del self.runtime['images'][role]
        with self.assertRaises(ValueError):
            plan(self.pins, self.runtime)

    def test_integrity_of_shared_archives(self):
        with tempfile.TemporaryDirectory() as directory:
            for info in self.pins['profiles'].values():
                path = Path(directory) / info['archive']
                path.write_bytes(b'fictional')
                info['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
            self.assertTrue(plan(self.pins, self.runtime, Path(directory))['archivesChecked'])
            path.write_bytes(b'changed')
            with self.assertRaises(ValueError):
                plan(self.pins, self.runtime, Path(directory))

    def test_bad_path_or_permission_rejected(self):
        self.pins['profiles']['cli']['archive'] = '../other.deb'
        with self.assertRaises(ValueError):
            plan(self.pins, self.runtime)
        self.pins['authorizesRelease'] = True
        with self.assertRaises(ValueError):
            plan(self.pins, self.runtime)
