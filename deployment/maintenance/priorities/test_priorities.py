# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import copy
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import priorities as p
import refresh_kev as feed

NOW = datetime(2026, 12, 22, 23, tzinfo=timezone.utc)
STAMP = NOW.isoformat()
ONE = timedelta(days=1)


class Priorities(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.kev = ({'state': 'current'}, {'CVE-2026-9001'})
        self.scan = dict(images=[], expectedImages=2, status='checked', completedAt=STAMP,
                         sources=[dict(name='kernel', scope='host-running-kernel', status='checked', findings=[])],
                         host=dict(status='checked', findings=[]))
        self.observed = ({}, {'base1'}, set())
        self.queue = dict(status='current', scanDate=STAMP, date=STAMP, items=[])
        for n in ('1', '2'):
            target, app = 'base' + n, 'role' + n
            finding = dict(id='CVE-2026-1000', package='db', installed='1.0', fixed='2.0',
                           type='debian', severity='HIGH', url='https://example.test')
            self.scan['images'].append(dict(status='checked', id=target, containers=[app],
                                            os=dict(family='debian', name='13'), findings=[finding]))
            self.observed[0][target] = {app}
            row = dict(finding, artifact=target, scope='runtime-image', containers=[app],
                       reviewBy=(NOW-ONE).isoformat(), status='needs-review')
            row['key'] = p.finding_key(row)
            self.queue['items'].append(row)
        self.row = self.queue['items'][0]

    def report(self):
        return p.assess(self.scan, self.queue, self.observed, self.kev, p.Receipts(self.root), NOW)

    def review(self, expiry=NOW+ONE):
        self.row['status'] = 'mitigated'
        self.row['decision'] = dict(status='mitigated', key=self.row['key'], reviewedAt=(NOW-ONE).isoformat(),
                                    expiresAt=expiry.isoformat(), reason='Manual reference')

    def test_grouping_preserves_both_keys_and_does_not_mutate(self):
        original = copy.deepcopy(self.queue)
        result = self.report()
        self.assertTrue(result['complete'])
        self.assertEqual(self.queue, original)
        self.assertEqual(result['counts']['HIGHOverdueWithFix'], 2)
        self.assertEqual(result['counts']['highIds'], 1)
        self.assertEqual(len(result['groups'][0]['keys']), 2)
        self.assertEqual(result['sharedWork'][0]['targets'], 2)
        self.assertFalse(result['authorizesRelease'])

    def test_separate_platforms(self):
        self.scan['images'][1]['os']['name'] = '12'
        self.assertEqual(self.report()['sharedWork'], [])

    def test_kev_beats_severity_even_without_a_listed_fix(self):
        change = dict(id='CVE-2026-9001', severity='LOW', fixed=None)
        self.row.update(change)
        self.row['key'] = p.finding_key(self.row)
        self.scan['images'][0]['findings'][0].update(change)
        result = self.report()
        self.assertTrue(result['groups'][0]['kev'])
        self.assertEqual(result['counts']['kevPending'], 1)
        self.assertEqual(result['counts']['HIGH'], 1)

    def test_kev_matches_on_accepted_rows_still_visible(self):
        self.review()
        self.kev = ({'state': 'current'}, {self.row['id']})
        self.assertEqual(len(self.report()['directMatches']), 2)
        self.assertEqual(self.report()['counts']['kevPending'], 1)

    def test_catalog_match_uses_current_review_status_without_changing_the_queue(self):
        self.kev = ({'state': 'current'}, {self.row['id']})
        self.review()
        self.assertEqual(self.report()['directMatches'][0]['status'], 'mitigated')
        for change in ({'expiresAt': STAMP}, {'key': 'different'}, {'reviewedAt': (NOW + ONE).isoformat()}):
            with self.subTest(change=change):
                self.review()
                self.row['decision'].update(change)
                original = json.dumps(self.queue)
                report = self.report()
                self.assertEqual(report['counts']['kevPending'], 2)
                self.assertEqual([r['status'] for r in report['directMatches']], ['needs-review'] * 2)
                self.assertEqual(json.dumps(self.queue), original)

    def test_expired_review_and_invalid_key_remain_pending(self):
        self.review()
        self.assertEqual(self.report()['counts']['pending'], 1)
        self.assertEqual(self.report()['expiryUTC'], {'2026-12-23': 1})
        self.review(NOW)
        self.assertEqual(self.report()['counts']['pending'], 2)
        self.review()
        self.row['decision']['key'] = 'different'
        self.assertEqual(self.report()['counts']['pending'], 2)

    def test_drift_partial_and_inconsistent_coverage(self):
        self.observed[0]['base1'] = {'different'}
        self.assertFalse(self.report()['complete'])
        self.observed[0]['base1'] = {'role1'}
        self.scan['status'] = 'incomplete'
        self.assertFalse(self.report()['complete'])
        self.scan['status'] = 'checked'
        self.scan['images'][0]['findings'].clear()
        self.assertFalse(self.report()['complete'])
        self.row['installed'] = 'changed'
        with self.assertRaises(ValueError):
            self.report()

    def test_old_queue_cannot_be_current(self):
        self.scan['completedAt'] = self.queue['scanDate'] = (NOW-2*ONE).isoformat()
        self.assertFalse(self.report()['complete'])

    def add_receipt(self, entry):
        self.review()
        raw = json.dumps({'byKey': {self.row['key']: entry}}).encode()
        receipt = self.root / 'proof.json'
        receipt.write_bytes(raw)
        receipt.chmod(0o600)
        self.row['decision']['reason'] = f'Proof {p.ROOT}/proof.json SHA256 {sha256(raw).hexdigest()}'
        return receipt

    def test_receipt_digest_key_and_replacement(self):
        path = self.add_receipt({'identity': [self.row[n] for n in p.FIELDS]})
        self.assertEqual(self.report()['evidence'], {'key-and-digest': 1})
        path.write_text('{}')
        self.assertEqual(self.report()['evidence'], {'missing-or-changed': 1})
        self.add_receipt({'identity': ['another advisory']})
        self.assertEqual(self.report()['evidence'], {'check-binding': 1})

    def test_explicit_role_format(self):
        entry = {k: self.row[k] for k in ('artifact','id','package','installed')}
        self.add_receipt(dict(entry, role='role1'))
        self.assertEqual(self.report()['evidence'], {'role-and-key': 1})
        self.add_receipt(dict(entry, role='other'))
        self.assertEqual(self.report()['evidence'], {'check-binding': 1})

    def test_package_bindings_check_severity_even_when_key_and_digest_match(self):
        self.review()
        path = self.root / 'bindings.json'
        identity = ['CVE-2026-1000', 'db', '1.0', 'HIGH', 'debian', '2.0']
        package = dict(version='1.0', issues={}, proof='a'*64)
        entry = dict(artifact='base1', role='role1', identity=identity, package=package)
        for change in ({}, dict(role='role2'), dict(artifact='base2'),
                       dict(identity=identity[:3]+['MEDIUM']+identity[4:]),
                       dict(package=dict(package, proof=None)), dict(package=None),
                       dict(package=dict(package, issues={'changed': 1}))):
            with self.subTest(change=change):
                raw = json.dumps({self.row['key']: {**entry, **change}}).encode()
                path.write_bytes(raw)
                path.chmod(0o600)
                self.row['decision']['reason'] = f'Proof {p.ROOT}/bindings.json SHA256 {sha256(raw).hexdigest()}'
                result = self.report()
                self.assertEqual(result['evidence'], {'check-binding' if change else 'role-and-key': 1})
                self.assertEqual(self.row['status'], 'mitigated')

    def test_no_symlinks_or_parent_access(self):
        self.add_receipt({'identity': []})
        (self.root / 'link.json').symlink_to('proof.json')
        (self.root / 'directory').symlink_to('.')
        for bad in ['../proof.json', 'directory/proof.json', 'link.json', '/proof.json']:
            with self.assertRaises((ValueError, OSError)):
                p.read_receipt(self.root, bad)

    def test_catalog_cache(self):
        data = dict(count=1000, dateReleased=STAMP, vulnerabilities=[
            dict(cveID=f'CVE-2025-{n}') for n in range(1000,2000)])
        raw = json.dumps(data).encode()
        cache = self.root / 'cache'
        cache.write_text(json.dumps(feed.parse_catalog(raw, NOW)))
        self.assertEqual(p.read_kev(cache, NOW)[0]['state'], 'current')
        self.assertEqual(p.read_kev(cache, NOW+2*ONE)[0]['state'], 'stale')
        self.assertEqual(p.read_kev(cache, NOW-ONE)[0]['state'], 'unavailable')
        data['vulnerabilities'][0] = data['vulnerabilities'][1]
        with self.assertRaises(ValueError):
            feed.parse_catalog(json.dumps(data).encode(), NOW)
        with self.assertRaises(ValueError):
            feed.parse_catalog(raw, NOW+15*ONE)
        self.kev = ({'state':'unavailable'}, set())
        self.assertFalse(self.report()['complete'])

    def test_movement_does_not_count_reruns_or_partial_scans(self):
        new = self.report()
        old = copy.deepcopy(new)
        old['scanDate'] = (NOW-ONE).isoformat()
        old['groups'][0]['id'] = 'another'
        diff = p.movement(old, new)
        self.assertEqual(diff['entered'], [self.row['id']])
        self.assertEqual(diff['left'], ['another'])
        new['lastScanChange'] = diff
        self.assertEqual(p.movement(new, new), diff)
        self.assertIsNone(p.movement(dict(old, complete=False), new))
        self.assertIsNone(p.movement(old, dict(new, complete=False)))

    def test_snapshot_races_preserve_prior_output(self):
        (self.root / 'security.json').write_text(json.dumps(self.scan))
        (self.root / 'security-queue.json').write_text(json.dumps(self.queue))
        report = self.root / 'security-priorities.json'
        report.write_text('prior')
        with patch.object(p, 'observe', side_effect=[self.observed, ({},set(),set())]):
            with self.assertRaisesRegex(ValueError, 'changed during'):
                p.generate(self.root, self.root/'missing', self.root)
        self.assertEqual(report.read_text(), 'prior')


class CommandLine(unittest.TestCase):
    def test_information_and_invalid_arguments_never_run_a_review(self):
        for args, status in [(['--help'], 0), (['--unknown'], 2), (['--prev'], 2)]:
            with self.subTest(args=args), patch.object(p, 'generate') as generate:
                out = StringIO()
                with redirect_stdout(out), redirect_stderr(out), self.assertRaises(SystemExit) as result:
                    p.main(args)
                self.assertEqual(result.exception.code, status)
                self.assertIn('--preview', out.getvalue())
                generate.assert_not_called()

    def test_service_still_generates_report_without_options(self):
        with patch.object(p, 'generate') as generate:
            p.main([])
            generate.assert_called_once_with(preview=False)

    def test_preview_keeps_existing_report_and_reports_incomplete_state(self):
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            old = folder / 'security-priorities.json'
            old.write_bytes(b'preserve this report')
            for n in ('security', 'security-queue'):
                (folder / (n + '.json')).write_text('{}')
            incomplete = dict(complete=False, issues=['incomplete'], counts={}, evidence={},
                              expiryUTC={}, directMatches=[])
            out = StringIO()
            with patch.object(p, 'observe', return_value=({}, set(), set())), \
                 patch.object(p, 'assess', return_value=incomplete), redirect_stdout(out), \
                 self.assertRaises(SystemExit) as result:
                p.generate(folder, folder/'missing', folder, preview=True)
            self.assertEqual(result.exception.code, 1)
            self.assertFalse(json.loads(out.getvalue())['complete'])
            self.assertEqual(old.read_bytes(), b'preserve this report')
            self.assertFalse((folder/'security-priorities.next').exists())
