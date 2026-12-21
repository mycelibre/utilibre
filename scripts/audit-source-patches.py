#!/usr/bin/env python3
"""Reconstruct the existing patch ledger offline using exact replay locks.

Capture records observed inputs, never approval. Preparation emits changed-file
blobs and patches, not a runnable build, deployment or dependency update.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit

from repair_runtime import ROOT, private_output, repo_file, run, sha256, write_private

LEDGER = ROOT / 'deployment/source-patches.json'
LOCK = ROOT / 'deployment/maintenance/source-replay.v1.json'
REV = re.compile(r'^[0-9a-f]{40}$')
SHA = re.compile(r'^[0-9a-f]{64}$')


def git(repo, *args, env=None):
    return run(['git', '-c', 'core.hooksPath=/dev/null', '-c', f'safe.directory={Path(repo).resolve()}',
                '-C', str(repo), *args], env=env).stdout


def validate_ledger(rows):
    records = {row['patch']: row for row in rows}
    if len(records) != len(rows):
        raise ValueError('Duplicate patch identity')
    for row in rows:
        repo_file(row['patch'])
        if not REV.fullmatch(row['revision']) or not isinstance(row['prerequisites'], list):
            raise ValueError('Invalid source revision or sequence')
        seen = set()
        for prerequisite in row['prerequisites']:
            if prerequisite not in records or prerequisite in seen or prerequisite == row['patch']:
                raise ValueError('Missing/repeated/cyclic prerequisite')
            if records[prerequisite]['revision'] != row['revision']:
                raise ValueError('Prerequisite revision mismatch')
            if not set(records[prerequisite]['prerequisites']).issubset(seen):
                raise ValueError('Prerequisite sequence is incomplete or unordered')
            seen.add(prerequisite)
    return records


def validate_lock(lock, records):
    recipes = lock.get('recipes', [])
    if (lock.get('schemaVersion') != 1 or lock.get('ledgerSha256') != sha256(LEDGER)
            or not isinstance(recipes, list) or len(recipes) != len(records)
            or {r['patch'] for r in recipes} != set(records)):
        raise ValueError('Replay lock does not cover the exact current ledger')
    for recipe in recipes:
        if (recipe.get('approval') != 'existing-ledger-reconstruction-only'
                or recipe.get('deployPermission') is not False or recipe.get('network') != 'none'
                or not REV.fullmatch(recipe.get('baselineTree', ''))
                or not REV.fullmatch(recipe.get('candidateTree', ''))):
            raise ValueError('Replay recipe exceeds its reviewed authority or lacks tree identity')
        for side in ('before', 'after'):
            states = recipe.get(side, [])
            if not states or len({r['path'] for r in states}) != len(states):
                raise ValueError('Missing/duplicate file preconditions')
            for item in states:
                if item['mode'] is None:
                    if item['sha256'] is not None:
                        raise ValueError('Deleted file cannot have a content hash')
                elif item['mode'] not in ('100644', '100755') or not SHA.fullmatch(item.get('sha256', '')):
                    raise ValueError('Invalid regular-file postcondition')
    return lock


def file_states(repo, tree, names, env):
    states = []
    for name in names:
        entry = git(repo, 'ls-tree', '-z', tree, '--', name, env=env)
        if not entry:
            states.append({'path': name, 'mode': None, 'sha256': None})
            continue
        header, found = entry.rstrip(b'\0').split(b'\t', 1)
        mode, kind, oid = header.decode().split()
        if found.decode() != name or kind != 'blob' or mode not in ('100644', '100755'):
            raise ValueError('Nonregular patch output requires a reviewed adapter')
        states.append({'path': name, 'mode': mode,
                       'sha256': hashlib.sha256(git(repo, 'cat-file', 'blob', oid, env=env)).hexdigest()})
    return states


def reconstruct(row, records, expected=None, prepare=None):
    if shutil.disk_usage(tempfile.gettempdir()).free < 2 * 1024**3:
        raise RuntimeError('Insufficient disposable-space headroom')
    source = Path(row['source'])
    if not source.is_absolute() or not (source / '.git').exists():
        raise ValueError('Pinned local repository missing')
    origin = git(source, 'remote', 'get-url', 'origin').decode().strip()
    parsed = urlsplit(origin)
    if parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError('Source origin must not contain credentials or query data')
    if git(source, 'rev-parse', row['revision'] + '^{commit}').decode().strip() != row['revision']:
        raise ValueError('Unsupported source revision')
    sequence = [*row['prerequisites'], row['patch']]
    patches = [{'path': name, 'sha256': sha256(repo_file(name)),
                'zeroContext': records[name].get('unidiffZero', False)} for name in sequence]
    identity = {'patch': row['patch'], 'revision': row['revision'], 'origin': origin, 'sequence': patches}
    if expected is not None and any(expected.get(k) != v for k, v in identity.items()):
        raise ValueError('Input or patch sequence differs from reviewed replay lock')
    with tempfile.TemporaryDirectory(prefix='utilibre-patch-audit-') as directory:
        candidate = Path(directory) / 'source'
        # Do not clone/fetch packs or inherit source hooks/configuration. The
        # disposable object store reads pinned source objects through Git's
        # native alternate-store mechanism; all new objects stay disposable.
        objects = git(source, 'rev-parse', '--path-format=absolute', '--git-path', 'objects').decode().strip()
        if ':' in objects or '\n' in objects or not Path(objects).is_dir():
            raise ValueError('Unsupported source object-store path')
        git(ROOT, 'init', '--bare', str(candidate))
        env = {'GIT_INDEX_FILE': directory + '/index', 'GIT_ALTERNATE_OBJECT_DIRECTORIES': objects}
        git(candidate, 'read-tree', row['revision'], env=env)
        base = git(candidate, 'write-tree', env=env).decode().strip()
        for step in patches:
            flags = ['--unidiff-zero'] if step['zeroContext'] else []
            git(candidate, 'apply', '--cached', '--check', *flags, str(repo_file(step['path'])), env=env)
            git(candidate, 'apply', '--cached', '--whitespace=nowarn', *flags, str(repo_file(step['path'])), env=env)
        after = git(candidate, 'write-tree', env=env).decode().strip()
        names = git(candidate, 'diff-tree', '--no-commit-id', '--name-only', '-r', '-z', base, after, env=env).decode().rstrip('\0').split('\0')
        if not names or not names[0]:
            raise ValueError('Empty recipe output')
        for name in names:
            if Path(name).is_absolute() or any(p in ('', '.', '..') for p in name.split('/')):
                raise ValueError('Invalid changed-file scope')
        exact = {**identity, 'baselineTree': base, 'candidateTree': after,
                 'before': file_states(candidate, base, names, env),
                 'after': file_states(candidate, after, names, env)}
        if expected is not None and any(expected.get(k) != v for k, v in exact.items()):
            raise ValueError('File scope, mode or output differs from reviewed replay lock')
        for step in reversed(patches):
            flags = ['--unidiff-zero'] if step['zeroContext'] else []
            git(candidate, 'apply', '--cached', '--reverse', '--check', *flags, str(repo_file(step['path'])), env=env)
            git(candidate, 'apply', '--cached', '--reverse', '--whitespace=nowarn', *flags, str(repo_file(step['path'])), env=env)
        if git(candidate, 'write-tree', env=env).decode().strip() != base:
            raise ValueError('Full sequence did not reverse exactly')
        if prepare:
            blobs = prepare / 'blobs'
            blobs.mkdir(mode=0o700)
            for item in exact['after']:
                if item['sha256'] and not (blobs / item['sha256']).exists():
                    data = git(candidate, 'show', f"{after}:{item['path']}", env=env)
                    (blobs / item['sha256']).write_bytes(data)
            for i, step in enumerate(patches):
                (prepare / f'{i:02d}.patch').write_bytes(repo_file(step['path']).read_bytes())
            write_private(prepare / 'candidate.json', json.dumps({**exact, 'deployPermission': False,
                'build': 'not-run', 'behavior': 'separate-required-gate'}, indent=2) + '\n')
        observed = []
        for item in exact['after']:
            file = source / item['path']
            observed.append((not file.exists() if item['sha256'] is None else
                file.is_file() and not file.is_symlink() and sha256(file) == item['sha256']))
        return exact, {'patch': row['patch'], 'revision': row['revision'],
            'patchSha256': patches[-1]['sha256'], 'files': len(names),
            'applies': True, 'reversible': True, 'exactOutputVerified': expected is not None,
            'currentSourceState': 'already-correct' if all(observed) else 'different-or-later-patches',
            'candidateTree': after, 'behavior': 'not-assessed-by-reconstruction', 'deployPermission': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report', help='New report file outside repository')
    parser.add_argument('--capture-lock', help='New observed lock outside repository; never approves recipes')
    parser.add_argument('--lock', type=Path, default=LOCK)
    parser.add_argument('--prepare', help='One exact ledger patch path; requires matching committed lock')
    parser.add_argument('--prepare-extra', help='One reviewed archive/vendor recipe ID; never resolves new inputs')
    parser.add_argument('--sandbox-binary', type=Path, help='Pinned bwrap for native source extraction')
    parser.add_argument('--artifact-cache', type=Path, help='Optional input files named by SHA-256; no automatic downloads')
    parser.add_argument('--output', help='New outside-repository candidate directory; required by --prepare')
    args = parser.parse_args()
    if (bool(args.prepare or args.prepare_extra) != bool(args.output)
            or (args.prepare and args.prepare_extra) or ((args.prepare or args.prepare_extra) and args.capture_lock)):
        parser.error('Preparation requires --output and cannot capture its own lock')
    if args.prepare_extra:
        from repair_archive_inputs import POLICY as EXTRA, validate_policy, replay
        policy = validate_policy(json.loads(EXTRA.read_text()))
        matching = [r for r in policy['recipes'] if r['id'] == args.prepare_extra]
        if len(matching) != 1:
            parser.error('Unknown extra recipe')
        output = private_output(args.output)
        replay(matching[0], args.sandbox_binary, prepare=output, artifact_cache=args.artifact_cache)
        print(json.dumps({'recipe': args.prepare_extra, 'prepared': str(output), 'deploymentPermission': False}))
        return
    rows = json.loads(LEDGER.read_text())
    records = validate_ledger(rows)
    lock = None
    if not args.capture_lock:
        lock = validate_lock(json.loads(args.lock.read_text()), records)
    if args.prepare and args.prepare not in records:
        parser.error('Unknown patch recipe')
    output = private_output(args.output) if args.output else None
    expected = {r['patch']: r for r in lock['recipes']} if lock else {}
    results, captures = [], []
    for row in rows:
        if args.prepare and row['patch'] != args.prepare:
            continue
        try:
            capture, result = reconstruct(row, records, expected.get(row['patch']), output)
            captures.append({**capture, 'id': 'patch-' + hashlib.sha256(row['patch'].encode()).hexdigest()[:16],
                'component': Path(row['source']).name, 'purpose': row['purpose'],
                'approval': 'existing-ledger-reconstruction-only', 'deployPermission': False,
                'category': 'existing-fix; see purpose, not presumed security', 'identifiers': [],
                'reviewBasis': ['deployment/source-patches.json'], 'upstreamStatus': 'unknown',
                'retireWhen': row['removeWhen'], 'network': 'none', 'privileges': 'unprivileged',
                'sideEffects': 'disposable Git objects and explicit private report/candidate only',
                'scope': 'source only; shared runtime impacts require service release review',
                'migration': 'not executed; use original service release procedure',
                'rollback': 'source reversal verified, not persistent-data rollback',
                'requiredTests': ['exact-sequence-and-output', 'service-behavior-before-release',
                                  'fresh-candidate-security-before-release'],
                'behavioralEvidence': 'historical leads only; not rerun by reconstruction'})
            results.append(result)
        except (OSError, ValueError, RuntimeError, KeyError) as error:
            results.append({'patch': row['patch'], 'applies': False, 'reversible': False,
                            'failure': type(error).__name__ + ': ' + str(error)})
    passed = sum(r['applies'] and r['reversible'] for r in results)
    if args.capture_lock and passed == len(rows):
        target = Path(args.capture_lock).absolute()
        if ROOT == target or ROOT in target.parents or target.resolve() != target:
            parser.error('Capture must be a new file outside the repository')
        write_private(target, json.dumps({'schemaVersion': 1, 'ledgerSha256': sha256(LEDGER),
            'approvalScope': 'existing recorded patches only; no build/deploy/security clearance',
            'recipes': captures}, indent=2, sort_keys=True) + '\n')
    report = {'schemaVersion': 1, 'checks': results, 'releaseApproval': False,
              'lockSha256': sha256(args.lock) if lock else None,
              'limitations': 'Reconstruction only; behavior/build/security checks remain required.'}
    if args.report:
        target = Path(args.report).absolute()
        if ROOT == target or ROOT in target.parents or target.resolve() != target:
            parser.error('Reports must be outside the source tree')
        write_private(target, json.dumps(report, indent=2, sort_keys=True) + '\n')
    print(json.dumps({'report': args.report, 'capture': args.capture_lock,
                      'checked': len(results), 'passed': passed, 'prepared': str(output) if output else None}))
    if passed != len(results):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
