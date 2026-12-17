"""Tests of real retained repairs and rejection behavior, never deployment."""
import copy
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import repair_archive_inputs as archive
import repair_checks as checks
from repair_runtime import ROOT, CommandFailure, private_output, run, sha256


class ArchiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.policy = json.loads(archive.POLICY.read_text())

    def test_every_tracked_patch_has_one_reviewed_disposition(self):
        archive.validate_policy(self.policy)
        ledger = json.loads((ROOT / 'deployment/source-patches.json').read_text())
        covered = [r['patch'] for r in ledger]
        covered += [p['path'] for r in self.policy['recipes'] for p in r['sequence']]
        covered += [r['patch'] for r in self.policy['dispositions']]
        tracked = run(['git', 'ls-files', '*.patch']).stdout.decode().splitlines()
        self.assertEqual(set(covered), set(tracked))
        self.assertEqual(len(covered), len(set(covered)))

    def test_pending_patch_drift_and_authority_are_rejected(self):
        for key, value in [('sha256', '0' * 64), ('reviewBasis', ['../outside']),
                           ('deployPermission', True), ('replayPermission', True),
                           ('status', 'approved')]:
            policy = copy.deepcopy(self.policy)
            row = next(r for r in policy['dispositions'] if r['status'] == 'pending-exact-replay')
            row[key] = value
            with self.subTest(field=key), self.assertRaises(ValueError):
                archive.validate_policy(policy)

    def test_malformed_identity_revision_scope_engine_and_authority_rejected(self):
        mutations = [('id', '../escape'), ('network', 'internet'), ('deployPermission', True),
                     ('patchEngine', 'try-something-else'), ('files', [])]
        for key, value in mutations:
            changed = copy.deepcopy(self.policy)
            changed['recipes'][0][key] = value
            with self.assertRaises(ValueError):
                archive.validate_policy(changed)
        changed = copy.deepcopy(self.policy)
        changed['recipes'].append(changed['recipes'][0])
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            archive.validate_policy(changed)
        changed = copy.deepcopy(self.policy)
        next(r for r in changed['recipes'] if r['input']['kind'] == 'git')['input']['revision'] = 'main'
        with self.assertRaisesRegex(ValueError, 'Immutable'):
            archive.validate_policy(changed)

    def test_real_native_library_repeats_and_prepares_exact_outputs(self):
        row = next(r for r in self.policy['recipes'] if r['component'] == 'wallabag')
        if not Path(row['input']['repository']).is_dir():
            self.skipTest('Retained immutable OTPHP input unavailable; not a verified replay')
        first = archive.replay(row)
        self.assertEqual(first, archive.replay(row))
        with tempfile.TemporaryDirectory(dir='/tmp') as directory:
            dest = private_output(Path(directory) / 'candidate')
            archive.replay(row, prepare=dest)
            for item in row['expected']['after']:
                self.assertEqual(sha256(dest / 'files' / item['path']), item['sha256'])
            self.assertFalse(json.loads((dest / 'candidate.json').read_text())['deploymentPermission'])
        for key in ('baselineTree', 'candidateTree'):
            changed = copy.deepcopy(row)
            changed['expected'][key] = '0' * 40
            with self.assertRaisesRegex(ValueError, 'differs'):
                archive.replay(changed)
        changed = copy.deepcopy(row)
        changed['sequence'][0]['sha256'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'drift'):
            archive.replay(changed)

    def test_reviewed_grist_companion_matches_compiled_fix_and_rejects_drift(self):
        row = next(r for r in self.policy['recipes'] if r['component'] == 'grist')
        if not Path(row['input']['repository']).is_dir():
            self.skipTest('Recorded Grist source unavailable')
        observed = archive.replay(row)
        self.assertEqual(observed, row['expected'])
        self.assertEqual(observed, archive.replay(row))
        changed = copy.deepcopy(row)
        changed['input']['revision'] = '0' * 40
        with self.assertRaises(RuntimeError):
            archive.replay(changed)
        changed = copy.deepcopy(row)
        changed['expected']['candidateTree'] = '0' * 40
        with self.assertRaisesRegex(ValueError, 'differs'):
            archive.replay(changed)
        changed = copy.deepcopy(row)
        changed['sourceCheck']['sha256'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'Unreviewed'):
            archive.replay(changed)
        changed = copy.deepcopy(row)
        changed['sourceCheck']['compilerSha256'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'compiler changed'):
            archive.replay(changed)

    def test_archive_member_and_cache_checks_do_not_extract_untrusted_paths(self):
        with tempfile.TemporaryDirectory(dir='/tmp') as directory:
            root = Path(directory)
            for kind in ('regular', 'duplicate', 'symlink'):
                file = root / (kind + '.tar')
                with tarfile.open(file, 'w') as output:
                    member = tarfile.TarInfo('project/file.txt')
                    if kind == 'symlink':
                        member.type, member.linkname = tarfile.SYMTYPE, '/etc/passwd'
                        output.addfile(member)
                    else:
                        member.size = 7
                        output.addfile(member, io.BytesIO(b'example'))
                        if kind == 'duplicate':
                            output.addfile(member, io.BytesIO(b'example'))
                item = {'path': str(file), 'sha256': sha256(file)}
                if kind == 'regular':
                    self.assertEqual(archive.tar_member(item, 'project/file.txt'), b'example')
                    cache = root / 'cache'
                    cache.mkdir()
                    shutil.copyfile(file, cache / item['sha256'])
                    moved = dict(item, path='/not-here/original.tar')
                    self.assertEqual(archive.tar_member(moved, 'project/file.txt', cache), b'example')
                    with self.assertRaisesRegex(ValueError, 'Unsafe'):
                        archive.tar_member(item, '../file.txt')
                    with self.assertRaisesRegex(ValueError, 'differs'):
                        archive.checked_artifact(dict(item, sha256='0' * 64))
                else:
                    with self.assertRaisesRegex(ValueError, 'nonregular'):
                        archive.tar_member(item, 'project/file.txt')

    def test_missing_or_unreviewed_extraction_sandbox_never_executes(self):
        with patch.object(archive, 'run') as execute:
            with self.assertRaisesRegex(RuntimeError, 'required'):
                archive.sandbox_program(None)
            with tempfile.TemporaryDirectory(dir='/tmp') as directory:
                fake = Path(directory) / 'bwrap'
                fake.write_text('FICTIONAL')
                with self.assertRaisesRegex(ValueError, 'Unreviewed'):
                    archive.sandbox_program(fake)
            execute.assert_not_called()


class NativeAdapterTests(unittest.TestCase):
    def setUp(self):
        self.check = json.loads((ROOT / 'deployment/maintenance/approved-repairs.v1.json').read_text())['artifactChecks'][0]

    def test_invalid_authority_and_drift_never_open_docker(self):
        with tempfile.TemporaryDirectory(dir='/tmp') as directory, patch.object(checks, 'run') as execute:
            for key, value in [('image', 'latest'), ('testSha256', '0' * 64), ('deployPermission', True)]:
                changed = dict(self.check, **{key: value})
                with self.assertRaises(ValueError):
                    checks.verify_image(changed, Path(directory))
            execute.assert_not_called()

    def test_private_library_uses_fixed_synthetic_state_not_production_mounts(self):
        options = checks.image_options('wallabag-private-library-native')
        self.assertEqual(options[options.index('--user')+1], '4007:4007')
        self.assertEqual(options.count('--tmpfs'), 2)
        self.assertNotIn('--mount', options)
        self.assertNotIn('--env-file', options)
        self.assertIn('MAILER_DSN=null://null', options)
        self.assertIn('WALLABAG_BASE_URL=http://isolated.example.invalid', options)
        self.assertIn('DATABASE_URL=sqlite:////app/data/db/isolated-regression.sqlite', options)
        self.assertEqual(checks.image_options('wallabag-otphp-native'), [])

    def test_timeout_malformed_empty_results_cleanup_only_owned_container(self):
        for result in (CommandFailure('synthetic timeout'), b'[]\n', b'', b'not JSON'):
            commands = []
            identity = 'a' * 64
            def execute(command, **kwargs):
                commands.append(command)
                if command[1] == 'image':
                    out = self.check['image'].encode()
                elif command[1] == 'create':
                    Path(command[command.index('--cidfile') + 1]).write_text(identity)
                    out = identity.encode()
                elif command[1] == 'start':
                    if isinstance(result, Exception):
                        raise result
                    out = result
                else:
                    out = b''
                return subprocess.CompletedProcess(command, 0, out, b'')
            with tempfile.TemporaryDirectory(dir='/tmp') as directory, patch.object(checks, 'run', side_effect=execute):
                with self.assertRaises((ValueError, RuntimeError)):
                    checks.verify_image(self.check, Path(directory))
            self.assertEqual(commands[-1], ['docker', 'rm', '--force', '--volumes', identity])
            creation = next(c for c in commands if c[1] == 'create')
            self.assertIn('--pull=never', creation)
            self.assertIn('--read-only', creation)
            self.assertEqual(creation[creation.index('--network') + 1], 'none')
            self.assertNotIn('docker.sock', ' '.join(creation))
            self.assertEqual(creation.count('--mount'), 1)


if __name__ == '__main__':
    unittest.main()
