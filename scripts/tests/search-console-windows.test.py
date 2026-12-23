# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Offline export and injected API fixtures, with no user data or network."""
from datetime import date, timedelta
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from zipfile import ZipFile

SCRIPTS = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('search_console_windows', SCRIPTS / 'search_console_windows.py')
gsc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gsc)
TODAY = date(2026, 12, 17)
SPEED = 'https://speed.utilibre.org/'
COUNTS = ',Clicks,Impressions,CTR,Position\n'


def day(n):
    return (TODAY - timedelta(days=n)).isoformat()


def row(key):
    return {'keys': [key], 'clicks': 1.0, 'impressions': 150.0, 'position': 7.5}


class SearchWindows(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / 'test.zip'
        self.calls = []
        self.pages = gsc.public_pages({'targets': [
            {'type': 'http', 'url': 'https://paste.utilibre.org/health'},
            {'type': 'http', 'url': 'https://utilibre.org.invalid/'},
        ]})

    def export(self, extra='', skip=0, duplicate=False):
        with ZipFile(self.path, 'w') as archive:
            archive.writestr('Filters.csv', 'Filter,Value\nSearch type,Web\nDate,Last 3 months\n' + extra)
            archive.writestr('Queries.csv', b'private-term\xff')
            archive.writestr('Chart.csv', 'Date' + COUNTS + ''.join(
                day(n) + (',0,0,,\n' if n > 7 else ',1,2,50%,5\n' if n > 1 else ',2,100,2%,10\n')
                for n in range(56, 0, -1) if n != skip) + (day(1) + ',1,2,50%,5\n' if duplicate else ''))
            archive.writestr('Pages.csv', 'Top pages' + COUNTS + SPEED + ',0,120,0%,15\n'
                             'https://paste.utilibre.org/,1,100,1%,4\n'
                             'https://paste.utilibre.org/private-id,3,200,1.5%,4\n'
                             'https://speed.utilibre.org/?q=private-query,0,600,0%,3\n')
            archive.writestr('Countries.csv', 'Country' + COUNTS + 'Guatemala,0,5,0%,1\n')
        return gsc.from_zip(self.path, self.pages)

    def test_equal_periods_and_weighted_position(self):
        result = self.export()
        self.assertEqual(self.export(), result)
        w = result['windows']
        self.assertEqual((w['week']['start'], w['week']['end']), (day(7), day(1)))
        self.assertEqual(w['previousMonth']['start'], day(56))
        self.assertAlmostEqual(w['week']['position'], 1060 / 112)
        self.assertAlmostEqual(w['week']['ctr'], 8 / 112)
        self.assertIsNone(w['previousWeek']['ctr'])
        self.assertIsNone(w['previousWeek']['position'])
        self.assertEqual(result['changes']['7_days'], {
            'clicks': 8, 'impressions': 112, 'position': None, 'ctr': None})
        self.assertIsNone(result['prior'])
        self.assertEqual(result['current']['start'], day(56))

    def test_release_timing_uses_both_windows_and_never_promises_a_recrawl(self):
        def notes(end):
            windows = gsc.periods({(end - timedelta(days=i)).isoformat(): gsc.metrics(1, 1, 1)
                                   for i in range(56)})
            return ' '.join(gsc.release_context(windows))

        before = gsc.render(self.export())
        self.assertIn('first full day after 2026-12-17', before)
        self.assertIn('first full day after 2026-12-20', before)
        between = notes(date(2026, 12, 20))
        self.assertIn('include the 2026-12-17 release', between)
        self.assertIn('first full day after 2026-12-20', between)
        partial = notes(date(2027, 2, 13))
        self.assertIn('include the 2026-12-20 release', partial)
        self.assertIn('include the 2026-12-22 release', partial)
        self.assertIn('through at least 2027-02-16', partial)
        complete = notes(date(2027, 2, 16))
        self.assertIn('Both 28-day periods fall after', complete)
        self.assertIn('first confirmed recrawl', complete)
        self.assertNotIn('include the', complete)

    def test_aggregate_compatibility(self):
        m = self.export()['windows']['week']
        path = self.path.with_suffix('.json')
        path.write_text(json.dumps(gsc.aggregate_input(m)))
        out = subprocess.check_output(['node', SCRIPTS / 'report-search-aggregates.mjs', path], timeout=10)
        self.assertEqual(json.loads(out)['searchTotals']['ctr'], m['ctr'])

    def test_no_raw_search_or_document_details(self):
        report = self.export()
        self.assertEqual(report['current']['positions4to15'], [SPEED, 'https://paste.utilibre.org/'])
        self.assertEqual(report['current']['lowCtr'], [SPEED])
        self.assertNotIn('private-', json.dumps(report) + gsc.render(report))
        self.assertIn('Unverified', gsc.render(report))
        self.assertNotIn('https://utilibre.org.invalid/', self.pages)

    def test_reject_filtered_missing_and_duplicate_dates(self):
        for options in ({'extra': 'Query,fake\n'}, {'skip': 28}, {'duplicate': True}):
            with self.subTest(**options), self.assertRaises(ValueError):
                self.export(**options)

    def test_malformed_data(self):
        for counts in [(1, 0, 0), (1.1, 3, 5), (0, 2, None), (True, 5, 1), (0, 1, float('inf'))]:
            with self.subTest(counts=counts), self.assertRaises(ValueError):
                gsc.metrics(*counts)
        self.path.write_bytes(b'private-invalid')
        r = subprocess.run(['python3', '-IB', SCRIPTS / 'search_console_windows.py', self.path],
                           capture_output=True, timeout=5)
        self.assertNotEqual(r.returncode, 0)
        self.assertNotIn(b'private-invalid', r.stderr + r.stdout)

    def post(self, host, path, body):
        self.calls.append(body)
        if 'dimensions' in body:
            self.assertEqual(host, 'www.googleapis.com')
            self.assertEqual(path, '/webmasters/v3/sites/sc-domain%3Autilibre.org/searchAnalytics/query')
            self.assertEqual(body['dataState'], 'final')
            self.assertEqual(body['type'], 'web')
            data = {'date': [day(i) for i in range(3, 59)],
                    'country': ['gtm'], 'page': [SPEED, SPEED + '?q=private-query']}
            if body['dimensions'][0] == 'page':
                self.assertEqual(body['dimensions'], ['page', 'date'])
                self.assertGreaterEqual(body['rowLimit'], 28 * len(self.pages))
                return {'rows': [dict(row(k), keys=[k, body['endDate']]) for k in data['page']]}
            return {'rows': [row(k) for k in data[body['dimensions'][0]]]}
        self.assertEqual((host, path), ('searchconsole.googleapis.com', '/v1/urlInspection/index:inspect'))
        self.assertEqual(body['siteUrl'], 'sc-domain:utilibre.org')
        canonical = gsc.DRAW if body['inspectionUrl'].startswith(gsc.DRAW) else SPEED + 'private-path'
        return {'inspectionResult': {'indexStatusResult': {
            'verdict': 'PASS', 'googleCanonical': canonical, 'lastCrawlTime': '2026-12-10T18:01:02Z'}}}

    def test_fixed_api_budget_and_finalized_windows(self):
        report = gsc.collect(self.post, self.pages, TODAY)
        self.assertEqual(len(self.calls), 5)
        self.assertIsNone(report['inspections'])
        self.assertEqual(report['current']['end'], day(3))
        self.assertEqual(report['prior']['end'], day(31))
        self.assertEqual(self.calls[3]['startDate'], day(58))
        pattern = self.calls[1]['dimensionFilterGroups'][0]['filters'][0]['expression']
        self.assertTrue(re.fullmatch(pattern, SPEED))
        self.assertFalse(re.fullmatch(pattern, SPEED + '?q=private-query'))
        self.assertIn('Guatemala', report['current']['countries'])
        self.assertNotIn('private-', json.dumps(report))

    def test_reviewed_landing_pages_fit_one_exact_filter(self):
        root = SCRIPTS.parent
        allowed = gsc.public_pages(json.loads((root / 'deployment/community/external-kuma/targets.json').read_bytes()))
        guides = json.loads((root / 'portal/src/pages/guide-index.generated.json').read_bytes())
        paths = {lang + '/' + path for guide in guides for lang, path in guide['paths'].items()}
        self.assertTrue(set(gsc.LANDING_GUIDES).issubset(paths))
        report = gsc.collect(self.post, allowed, TODAY)
        self.assertEqual(len(self.calls), 5)
        self.assertEqual(len(gsc.CHECKS), 10)
        pattern = self.calls[1]['dimensionFilterGroups'][0]['filters'][0]['expression']
        self.assertLessEqual(len(pattern), 4096)
        self.assertTrue(all(re.fullmatch(pattern, page) for page in allowed))
        tasks = json.loads(subprocess.check_output([
            'node', '--input-type=module', '-e',
            "import {tasks} from './portal/src/pages/task-index.ts';console.log(JSON.stringify(tasks.map(t=>t.paths)))"
        ], cwd=root, timeout=10))
        self.assertEqual([lang + '/' + t[lang] for t in tasks for lang in ('en', 'es')], list(gsc.TASK_PATHS))
        self.assertEqual(len(set(gsc.TASK_PATHS)), 20)
        for path in (*gsc.LANDING_GUIDES, *gsc.TASK_PATHS):
            page = gsc.PORTAL + path
            self.assertIn(page, gsc.render(report))
            self.assertNotIn(page, gsc.CHECKS)
            for suffix in ('?q=private', '/private', '#private'):
                self.assertIsNone(re.fullmatch(pattern, page + suffix))
        for url in ('https://jscadXutilibre.org/', 'http://utilibre.org/', 'https://redlib.utilibre.org/r/private'):
            self.assertIsNone(re.fullmatch(pattern, url))

    def test_weeks_with_sparse_daily_page_rows(self):
        def post(host, path, body):
            if body.get('dimensions') != ['page', 'date'] or body['endDate'] != day(3):
                return self.post(host, path, body)
            self.calls.append(body)
            return {'rows': [
                dict(row(None), keys=[SPEED, day(30)]),
                dict(row(None), keys=[SPEED, day(16)]),
                dict(row(None), keys=[SPEED, day(10)]),
                dict(row(None), keys=[SPEED, day(9)], clicks=0, impressions=50, position=5),
                dict(row(None), keys=[SPEED, day(3)], clicks=2, impressions=150, position=9),
                dict(row(None), keys=[SPEED + '?private-query', day(3)]),
                dict(row(None), keys=[gsc.PORTAL + 'en/merge-pdf', day(8)]),
            ]}
        report = gsc.collect(post, self.pages, TODAY)
        self.assertEqual(len(self.calls), 5)
        self.assertEqual(report['current']['pages'][SPEED]['impressions'], 650)
        self.assertEqual(report['weeklyPages']['week'][SPEED], gsc.metrics(2, 200, 8))
        self.assertEqual(report['weeklyPages']['previousWeek'], {SPEED: gsc.metrics(2, 300, 7.5)})
        self.assertIn('| 300 | 200 | -100 | 2 | 2 |', gsc.render(report))
        self.assertNotIn('private-query', json.dumps(report))
        self.assertNotIn(day(8), json.dumps(report))
        self.assertIn('Reported only in the latest week', gsc.render(report))
        self.assertNotIn('Reported only in the previous week', gsc.render(report))
        self.assertNotIn('weeklyPages', self.export())

    def test_reject_duplicate_and_unexpected_daily_page_rows(self):
        valid = dict(row(None), keys=[SPEED, day(3)])
        for rows in ([valid, valid], [dict(valid, keys=[SPEED, day(2)])],
                     [dict(valid, keys=[SPEED, 'not-a-date'])], [row(SPEED)]):
            def post(host, path, body):
                if body['dimensions'][0] == 'page':
                    return {'rows': rows}
                return self.post(host, path, body)
            with self.assertRaises(ValueError):
                gsc.collect(post, self.pages, TODAY)

    def test_optional_inspection_is_scoped(self):
        report = gsc.collect(self.post, self.pages, TODAY, inspect=True)
        self.assertEqual(len(self.calls), 15)
        self.assertEqual([x['inspectionUrl'] for x in self.calls[5:]], list(gsc.CHECKS))
        self.assertEqual(report['inspections'][gsc.DRAW + '?lang=en']['canonical'], 'expected')
        self.assertEqual(report['inspections'][SPEED]['canonical'], 'different')
        self.assertNotIn('private-', json.dumps(report) + gsc.render(report))

    def test_failure_does_not_retry_or_produce_empty_report(self):
        def fail(*args):
            self.calls.append(args)
            return {'rows': []}
        with self.assertRaises(ValueError):
            gsc.collect(fail, self.pages, TODAY, inspect=True)
        self.assertEqual(len(self.calls), 1)

    def test_bundle_replaces_only_after_complete_result(self):
        report = self.export()
        directory = self.path.parent
        bundle = directory / 'weekly.json'
        gsc.save_weekly(directory, report)
        self.assertEqual(bundle.stat().st_mode & 0o777, 0o600)
        first = bundle.read_bytes()
        self.assertEqual(json.loads(first)['markdown'], gsc.render(report))
        with self.assertRaises(ValueError):
            gsc.save_weekly(directory, dict(report, invalid=float('nan')))
        self.assertEqual(bundle.read_bytes(), first)
        gsc.save_weekly(directory, gsc.collect(self.post, self.pages, TODAY))
        self.assertNotEqual(bundle.read_bytes(), first)
        directory.chmod(0o755)
        with self.assertRaises(ValueError):
            gsc.save_weekly(directory, report)


if __name__ == '__main__':
    unittest.main()
