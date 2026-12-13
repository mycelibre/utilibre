import copy
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / 'verify-approved-repairs.py'
spec = importlib.util.spec_from_file_location('verify_approved_repairs', SCRIPT)
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class ApprovedRepairTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.policy = json.loads(audit.POLICY.read_text())

    def test_exact_reviewed_manifest(self):
        self.assertEqual(len(audit.validate(self.policy)['recipes']), 3)
        changed = copy.deepcopy(self.policy)
        changed['recipes'][0]['deployPermission'] = True
        with self.assertRaisesRegex(ValueError, 'approval|authority'):
            audit.validate(changed)
        changed = copy.deepcopy(self.policy)
        changed['recipes'][0]['input']['revision'] = '0' * 40
        with self.assertRaisesRegex(ValueError, 'reviewed ledger'):
            audit.validate(changed)

    def test_unsupported_revision_and_patch_drift_fail_closed(self):
        recipe = copy.deepcopy(self.policy['recipes'][0])
        if not Path(recipe['input']['localRepository']).is_dir():
            self.skipTest('Pinned local source is not available in this environment')
        recipe['input']['revision'] = '0' * 40
        with self.assertRaisesRegex((ValueError, RuntimeError), 'revision|git'):
            audit.verify_patch(recipe)
        recipe = copy.deepcopy(self.policy['recipes'][0])
        recipe['implementation']['sha256'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'Patch bytes'):
            audit.verify_patch(recipe)

    def test_unexpected_changed_file_is_rejected(self):
        recipe = copy.deepcopy(self.policy['recipes'][0])
        if not Path(recipe['input']['localRepository']).is_dir():
            self.skipTest('Pinned local source is not available in this environment')
        recipe['files'][0]['path'] = 'src/unsupported.ts'
        with self.assertRaisesRegex(ValueError, 'outside the approved scope'):
            audit.verify_patch(recipe)

    def test_existing_state_and_normalized_replay_are_stable(self):
        recipes = self.policy['recipes'][:2]
        if any(not Path(recipe['input']['localRepository']).is_dir() for recipe in recipes):
            self.skipTest('Pinned local source is not available in this environment')
        for recipe in recipes:
            first = audit.verify_patch(recipe)
            second = audit.verify_patch(recipe)
            self.assertEqual(first, second)
            self.assertEqual(first['currentSourceState'], 'already-correct')
            self.assertEqual(first['baselineRegression'], 'failed-as-expected')

    def test_missing_tool_and_timeout_are_failures(self):
        with self.assertRaisesRegex(RuntimeError, 'unavailable'):
            audit.checked(['/definitely-not-installed-utilibre-repair-tool'])
        with self.assertRaisesRegex(RuntimeError, 'timed out'):
            audit.checked([sys.executable, '-c', 'import time;time.sleep(1)'], timeout=0.01)

    def test_malformed_and_stale_scanner_reports_are_not_clearance(self):
        with tempfile.TemporaryDirectory(prefix='utilibre-repair-test-', dir='/tmp') as directory:
            path = Path(directory) / 'scan.json'
            path.write_text('{bad json')
            self.assertEqual(audit.assess_security(path, 48)['status'], 'failed')
            path.write_text(json.dumps({'status': 'checked', 'images': [], 'expectedImages': 0,
                                        'completedAt': '2026-10-01T00:00:00Z',
                                        'database': {'updatedAt': '2026-10-01T00:00:00Z'}}))
            self.assertEqual(audit.assess_security(path, 48)['status'], 'stale')
            self.assertEqual(audit.assess_security('/tmp/nonexistent-utilibre-scanner-report', 48)['status'], 'failed')

    def test_shared_config_has_no_change_on_repeat(self):
        recipe = self.policy['recipes'][2]
        self.assertEqual(audit.verify_compose(recipe), audit.verify_compose(recipe))
        changed = copy.deepcopy(recipe)
        changed['input']['sha256'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'without review'):
            audit.verify_compose(changed)


if __name__ == '__main__':
    unittest.main()
