import copy
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from repair_runtime import ROOT, clean_env, private_output, repo_file, run, sha256
from repair_checks import verify_check, POLICY as CHECK_POLICY


def module(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / file)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


source = module('source_audit', 'audit-source-patches.py')
security = module('assessment', 'assess-repair-candidate.py')


class SourceReplayTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = json.loads(source.LEDGER.read_text())
        cls.records = source.validate_ledger(cls.rows)
        cls.lock = json.loads(source.LOCK.read_text())

    def test_complete_lock_covers_original_ledger(self):
        self.assertEqual(self.lock['ledgerSha256'], sha256(source.LEDGER))
        self.assertEqual({r['patch'] for r in self.lock['recipes']}, set(self.records))
        for r in self.lock['recipes']:
            self.assertFalse(r['deployPermission'])
            self.assertEqual(r['approval'], 'existing-ledger-reconstruction-only')
            self.assertTrue(r['before'] and r['after'])

    def test_missing_or_reordered_prerequisite_is_rejected(self):
        rows = copy.deepcopy(self.rows)
        row = next(r for r in rows if len(r['prerequisites']) == 3)
        row['prerequisites'].reverse()
        with self.assertRaisesRegex(ValueError, 'unordered'):
            source.validate_ledger(rows)
        rows = copy.deepcopy(self.rows)
        rows[0]['prerequisites'] = ['missing.patch']
        with self.assertRaisesRegex(ValueError, 'Missing'):
            source.validate_ledger(rows)

    def test_real_sequence_replays_and_prepares_without_source_mutation(self):
        row = next(r for r in self.rows if r['patch'].endswith('wakapi-go-security-20261011.patch'))
        if not Path(row['source']).is_dir():
            self.skipTest('Exact local source unavailable; not a passed replay')
        expected = next(r for r in self.lock['recipes'] if r['patch'] == row['patch'])
        first, result = source.reconstruct(row, self.records, expected)
        second, again = source.reconstruct(row, self.records, expected)
        self.assertEqual(first, second)
        self.assertEqual(result, again)
        self.assertTrue(result['exactOutputVerified'])
        with tempfile.TemporaryDirectory() as directory:
            prepared = private_output(Path(directory) / 'candidate')
            source.reconstruct(row, self.records, expected, prepared)
            receipt = json.loads((prepared / 'candidate.json').read_text())
            self.assertFalse(receipt['deployPermission'])
            for item in receipt['after']:
                if item['sha256']:
                    self.assertEqual(sha256(prepared / 'blobs' / item['sha256']), item['sha256'])

    def test_changed_revision_patch_output_and_file_scope_are_rejected(self):
        row = self.rows[0]
        if not Path(row['source']).is_dir():
            self.skipTest('Exact local source unavailable')
        expected = next(r for r in self.lock['recipes'] if r['patch'] == row['patch'])
        for key, changed in [('revision', '0'*40), ('candidateTree', '0'*40), ('after', [])]:
            wrong = copy.deepcopy(expected)
            wrong[key] = changed
            with self.assertRaisesRegex(ValueError, 'differs'):
                source.reconstruct(row, self.records, wrong)
        wrong = copy.deepcopy(expected)
        wrong['sequence'][0]['sha256'] = '0'*64
        with self.assertRaisesRegex(ValueError, 'differs'):
            source.reconstruct(row, self.records, wrong)


class ExecutionTests(unittest.TestCase):
    def test_credentials_and_user_tool_options_are_not_inherited(self):
        with patch.dict(os.environ, {'AWS_SECRET_ACCESS_KEY': 'SYNTHETIC', 'NODE_OPTIONS': '--inspect',
                                     'PYTHONPATH': '/untrusted', 'GIT_CONFIG_COUNT': '1'}):
            for name in ('AWS_SECRET_ACCESS_KEY', 'NODE_OPTIONS', 'PYTHONPATH', 'GIT_CONFIG_COUNT'):
                self.assertNotIn(name, clean_env())
        self.assertEqual(clean_env()['GIT_ALLOW_PROTOCOL'], 'file')

    def test_bounds_timeouts_missing_programs(self):
        with self.assertRaisesRegex(RuntimeError, 'unavailable'):
            run(['/not-installed-utilibre-test'])
        with self.assertRaisesRegex(RuntimeError, 'timed out') as timeout:
            run([sys.executable, '-c', 'import time;print("FICTIONAL timeout evidence",flush=True);time.sleep(5)'], timeout=0.1)
        self.assertIn(b'FICTIONAL timeout evidence', timeout.exception.stdout)
        with self.assertRaisesRegex(RuntimeError, 'bound'):
            run([sys.executable, '-c', 'import sys;sys.stdout.write("x" * (9*1024**2))'])

    def test_report_overwrite_repo_path_and_symlink_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            target = private_output(Path(directory) / 'report')
            self.assertEqual(target.stat().st_mode & 0o777, 0o700)
            with self.assertRaises(FileExistsError):
                private_output(target)
            with self.assertRaises(ValueError):
                private_output(ROOT / 'never-create-report')
            (Path(directory) / 'link').symlink_to(ROOT)
            with self.assertRaises(ValueError):
                private_output(Path(directory) / 'link' / 'never-create-report')

    def test_native_test_drift_and_unapproved_commands_fail_closed(self):
        check = json.loads(CHECK_POLICY.read_text())['checks'][0]
        changed = copy.deepcopy(check)
        changed['files'][0]['sha256'] = '0'*64
        with self.assertRaisesRegex(ValueError, 'without review'):
            verify_check(changed)
        changed = copy.deepcopy(check)
        changed['id'] = 'execute-anything'
        with self.assertRaisesRegex(ValueError, 'Unreviewed'):
            verify_check(changed)


class AssessmentTests(unittest.TestCase):
    def test_large_export_requires_exact_digest_size_and_space(self):
        with tempfile.TemporaryDirectory() as work:
            src = Path(work) / 'image.tar'
            dest = Path(work) / 'staged.tar'
            src.write_bytes(b'fixture')
            self.assertEqual(security.stage_input(src, dest, 'image'), sha256(src))
            dest.unlink()
            with self.assertRaisesRegex(ValueError, 'pin requires'):
                security.stage_input(src, dest, 'image', '1' * 64)
            # Sparse files only exercise preflight checks. No large copies.
            with src.open('wb') as stream:
                stream.truncate(1024**3 + 1)
            with self.assertRaisesRegex(ValueError, 'bounded assessment'):
                security.stage_input(src, dest, 'image')
            with self.assertRaisesRegex(ValueError, 'pin requires'):
                security.stage_input(src, dest, 'image', 'bad pin')
            with self.assertRaisesRegex(ValueError, 'pin requires'):
                security.stage_input(src, dest, 'npm', 'a' * 64)
            with patch.object(security.shutil, 'disk_usage') as space:
                space.return_value.free = 2 * 1024**3
                with self.assertRaisesRegex(ValueError, 'disk space'):
                    security.stage_input(src, dest, 'image', '1' * 64)
                space.return_value.free = 12 * 1024**3
                with src.open('wb') as stream:
                    stream.truncate(1536 * 1024**2 + 1)
                with self.assertRaisesRegex(ValueError, 'bounded assessment'):
                    security.stage_input(src, dest, 'image', '1' * 64)
            self.assertFalse(dest.exists())

    def sample(self):
        return {'SchemaVersion': 2, 'CreatedAt': 'volatile', 'Results': [
            {'Type': 'npm', 'Class': 'lang-pkgs', 'Target': 'package-lock.json', 'Packages': [{'Name': 'test'}],
             'Vulnerabilities': [{'VulnerabilityID': 'CVE-SYNTHETIC', 'PkgName': 'test',
                 'InstalledVersion': '1', 'Severity': 'LOW'}]}]}

    def test_all_severities_retained_no_automatic_clearance(self):
        value = security.normalize(self.sample(), 'npm')
        self.assertEqual(value['status'], 'findings-need-review')
        self.assertEqual(len(value['findings']), 1)
        self.assertFalse(value['releaseApproval'])

    def test_normalization_stable_but_does_not_hide_changed_finding(self):
        raw = self.sample()
        other = copy.deepcopy(raw)
        other['CreatedAt'] = 'later'
        self.assertEqual(security.normalize(raw, 'npm'), security.normalize(other, 'npm'))
        other['Results'][0]['Vulnerabilities'][0]['Severity'] = 'HIGH'
        self.assertNotEqual(security.normalize(raw, 'npm'), security.normalize(other, 'npm'))

    def test_malformed_empty_or_wrong_ecosystem_never_passes(self):
        for bad in ([], {}, {'SchemaVersion': 2, 'Results': []}, {'SchemaVersion': 2, 'Results': [{}]}):
            with self.assertRaises(ValueError):
                security.normalize(bad, 'npm')
        with self.assertRaisesRegex(ValueError, 'ecosystem'):
            security.normalize(self.sample(), 'pip')
        bad = self.sample()
        bad['Results'][0]['Vulnerabilities'] = [{}]
        with self.assertRaisesRegex(ValueError, 'Malformed'):
            security.normalize(bad, 'npm')

    def test_language_packages_cannot_mask_missing_os_coverage(self):
        bad = self.sample()
        bad['Metadata'] = {'OS': {'Family': 'debian'}}
        with self.assertRaisesRegex(ValueError, 'OS'):
            security.normalize(bad, 'image')

    def test_missing_isolation_does_not_fall_back_to_host_scan(self):
        with patch.object(security.shutil, 'which', return_value=None), patch.object(security, 'run') as execute:
            with self.assertRaisesRegex(RuntimeError, 'unsandboxed'):
                security.scan(Path('/not-a-snapshot'), [], Path('/tmp'), 'archived', 'npm')
            execute.assert_not_called()

    def test_no_network_production_sockets_or_suppression_in_scanner_command(self):
        cmd = security.sandbox_command('/usr/bin/bwrap', Path('/snapshot'), Path('/input'), Path('/report'), 'npm')
        self.assertIn('--unshare-all', cmd)
        self.assertIn('--skip-db-update', cmd)
        self.assertIn('--skip-java-db-update', cmd)
        self.assertIn('--skip-check-update', cmd)
        self.assertIn('--disable-telemetry', cmd)
        self.assertIn('--include-dev-deps', cmd)
        self.assertIn('--clearenv', cmd)
        self.assertEqual(cmd[cmd.index('--ignorefile')+1], '/dev/null')
        self.assertNotIn('--severity', cmd)
        self.assertNotIn('--ignore-unfixed', cmd)
        for value in cmd:
            self.assertNotIn('docker.sock', value)
            self.assertNotIn('/var/lib/utilibre', value)

    def test_unreviewed_sandbox_is_not_executed(self):
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / 'bwrap'
            binary.write_text('unreviewed fixture')
            with patch.object(security, 'run') as execute:
                with self.assertRaisesRegex(ValueError, 'Sandbox binary differs'):
                    security.scan(Path('/not-a-snapshot'), [], Path(directory), 'archived', 'npm', binary)
                execute.assert_not_called()

    def test_image_command_uses_its_own_supported_input_flags(self):
        cmd = security.sandbox_command('/usr/bin/bwrap', Path('/snapshot'), Path('/input'), Path('/report'), 'image')
        self.assertNotIn('--include-dev-deps', cmd)
        self.assertIn('--input', cmd)
        self.assertEqual(cmd[-1], '/input/artifact.tar')
        self.assertIn('--list-all-pkgs', cmd)

    def test_scanner_scratch_and_stream_limits_are_independent(self):
        with tempfile.TemporaryDirectory() as scratch:
            cmd = security.sandbox_command('/usr/bin/bwrap', Path('/snapshot'), Path('/input'),
                                           Path('/report'), 'image', scratch)
            i = cmd.index(scratch)
            self.assertEqual(cmd[i-1:i+2], ['--bind', scratch, '/tmp'])
            self.assertIn('--unshare-all', cmd)
            self.assertIn('--offline-scan', cmd)
            self.assertIn('--ro-bind', cmd)
            program = 'import resource;print(resource.getrlimit(resource.RLIMIT_FSIZE)[0])'
            argv = [sys.executable, '-I', '-c', program]
            self.assertEqual(int(run(argv).stdout), 8 * 1024**2)
            self.assertEqual(int(run(argv, file_limit=256 * 1024**2).stdout), 256 * 1024**2)
            with self.assertRaisesRegex(ValueError, 'file limit'):
                run(argv, file_limit=256 * 1024**2 + 1)
            with self.assertRaisesRegex(ValueError, 'isolated image scanner'):
                run(argv, file_limit=256 * 1024**2, large_image_scan=True)
            with self.assertRaisesRegex(RuntimeError, 'output exceeded'):
                run([sys.executable, '-I', '-c', 'print("x"*(8*1024**2))'], file_limit=256 * 1024**2)

    def test_evidence_binding_checks_raw_bytes_normalization_and_policy(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            raw = root / 'raw.json'
            raw.write_text(json.dumps(self.sample()))
            policy = json.loads(security.POLICY.read_text())
            report = security.normalize(self.sample(), 'npm') | {
                'expectedType': 'npm', 'rawSha256': sha256(raw), 'policySha256': sha256(security.POLICY),
                'engine': policy['engine'], 'snapshotSha256': 'a'*64, 'inputs': [{'name': 'package-lock.json', 'sha256': 'b'*64}]}
            path = root / 'assessment.json'
            path.write_text(json.dumps(report))
            observed = security.inspect_assessment(path)
            self.assertEqual(observed['freshness'], 'unverified')
            self.assertEqual(observed['findingOccurrences'], 1)
            self.assertFalse(observed['releaseApproval'])
            report['findings'] = []
            path.write_text(json.dumps(report))
            with self.assertRaisesRegex(ValueError, 'Normalized'):
                security.inspect_assessment(path)
            raw.write_text('{}')
            with self.assertRaisesRegex(ValueError, 'Raw evidence'):
                security.inspect_assessment(path)

    def test_comparison_refuses_changed_db_and_preserves_duplicate_occurrences(self):
        first = security.normalize(self.sample(), 'npm') | {
            'snapshotSha256': 'a'*64, 'policySha256': 'b'*64, 'engine': {'version': 'fixture'},
            'expectedType': 'npm', 'scannerArguments': ['fixture-only']}
        second = copy.deepcopy(first)
        second['findings'].append(first['findings'][0])
        result = security.compare(first, second)
        self.assertEqual(len(result['newlyDetected']), 1)
        self.assertEqual(result['unchangedOccurrences'], 1)
        self.assertFalse(result['releaseApproval'])
        second['snapshotSha256'] = 'c'*64
        with self.assertRaisesRegex(ValueError, 'identical'):
            security.compare(first, second)
        second = copy.deepcopy(first)
        second['scannerArguments'] = ['changed-scope']
        with self.assertRaisesRegex(ValueError, 'identical'):
            security.compare(first, second)

    def test_snapshot_tampering_is_rejected_with_synthetic_private_inputs(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cache = root / 'cache'
            for name in security.DB_FILES:
                file = cache / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text(json.dumps({'UpdatedAt': '2026-10-14T00:00:00Z'}) if name.endswith('.json') else 'FICTIONAL DATABASE')
            engine = root / 'engine'
            engine.write_text('FICTIONAL NONEXECUTABLE ENGINE')
            policy = root / 'policy.json'
            policy.write_text(json.dumps({'engine': {'sha256': sha256(engine)}}))
            output = private_output(root / 'snapshot')
            with patch.object(security, 'POLICY', policy):
                security.capture(cache, engine, output)
                self.assertEqual(security.verify_snapshot(output)['files']['db/trivy.db'], sha256(cache / 'db/trivy.db'))
                (output / 'trivy').chmod(0o600)
                (output / 'trivy').write_text('CHANGED FIXTURE')
                with self.assertRaisesRegex(ValueError, 'identity'):
                    security.verify_snapshot(output)


if __name__ == '__main__':
    unittest.main()
