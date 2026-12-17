"""Exact archive/vendor repair reconstruction; no build or release operations.

Uses Git's existing strict patch machinery and native dpkg-source extraction.
Only fixed reviewed source artifacts are accepted. No recipe supplies commands.
"""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import shutil
import tarfile
import tempfile

from repair_runtime import ROOT, repo_file, run, sha256, write_private

POLICY = ROOT / 'deployment/maintenance/source-replay-extra.v1.json'
SANDBOX_POLICY = ROOT / 'deployment/maintenance/assessment-policy.v1.json'


def validate_policy(policy):
    if not isinstance(policy, dict) or policy.get('schemaVersion') != 1:
        raise ValueError('Unsupported extra repair schema')
    recipes = policy.get('recipes')
    if not isinstance(recipes, list) or not recipes or len(recipes) > 100:
        raise ValueError('Missing or oversized extra recipe inventory')
    identities, patches = set(), set()
    for recipe in recipes:
        identity = recipe.get('id', '')
        if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,99}', identity) or identity in identities:
            raise ValueError('Invalid or duplicate extra recipe identity')
        identities.add(identity)
        if (recipe.get('network') != 'none' or recipe.get('deployPermission') is not False
                or recipe.get('approval') != 'historical-reconstruction-only'):
            raise ValueError('Extra recipe exceeds reviewed authority')
        if recipe.get('patchEngine', 'git') not in ('git', 'gnu-patch'):
            raise ValueError('Unreviewed patch engine')
        if recipe.get('input', {}).get('kind') not in ('git', 'dsc', 'tar-members'):
            raise ValueError('Unsupported input adapter')
        if recipe['input']['kind'] == 'git' and not re.fullmatch(r'[a-f0-9]{40}', recipe['input'].get('revision', '')):
            raise ValueError('Immutable Git revision required')
        for artifact in recipe['input'].get('artifacts', []):
            if not re.fullmatch(r'[a-f0-9]{64}', artifact.get('sha256', '')):
                raise ValueError('Exact artifact hash required')
        if not recipe.get('sequence') or not recipe.get('files') or not recipe.get('reviewBasis'):
            raise ValueError('Missing source scope or review evidence')
        for step in recipe['sequence']:
            path = safe_relative(step['path'])
            if path in patches or not re.fullmatch(r'[a-f0-9]{64}', step.get('sha256', '')):
                raise ValueError('Duplicate patch or invalid checksum')
            patches.add(path)
        for file in recipe['files']:
            safe_relative(file['path'])
        if recipe.get('sourceCheck') and (recipe['id'] != 'grist-image-size-api'
                or recipe['sourceCheck'].get('adapter') != 'deployment/maintenance/js-closure/check-source-companion.mjs'
                or sha256(repo_file(recipe['sourceCheck']['adapter'])) != recipe['sourceCheck'].get('sha256')
                or not re.fullmatch(r'[a-f0-9]{64}', recipe['sourceCheck'].get('compilerSha256', ''))):
            raise ValueError('Unreviewed source correspondence adapter')
    for item in policy.get('dispositions', []):
        if (safe_relative(item['patch']) in patches or item.get('replayPermission') is not False
                or item.get('deployPermission') is not False):
            raise ValueError('Disposition conflicts with replay inventory')
        if (item.get('status') not in ('superseded-private-candidate', 'superseded-by-source-patch',
                                       'pending-exact-replay')
                or sha256(repo_file(item['patch'])) != item.get('sha256')
                or not item.get('reviewBasis') or not item.get('reason')):
            raise ValueError('Invalid or changed patch disposition')
        for path in item['reviewBasis']:
            repo_file(path)
        patches.add(item['patch'])
    return policy


def load_source_audit():
    spec = importlib.util.spec_from_file_location('existing_source_audit', ROOT / 'scripts/audit-source-patches.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def safe_relative(value):
    if not isinstance(value, str) or not value or '\\' in value or Path(value).is_absolute() or any(
            part in ('', '.', '..') for part in value.split('/')):
        raise ValueError('Unsafe source member/path')
    return value


def regular(path):
    path = Path(path).absolute()
    if path.resolve() != path or not path.is_file():
        raise ValueError('Source input missing or linked')
    return path


def checked_artifact(item, cache=None):
    candidate = Path(item['path'])
    if cache is not None:
        cached = Path(cache) / item['sha256']
        if cached.exists():
            candidate = cached
    path = regular(candidate)
    if path.stat().st_size > 512 * 1024**2 or sha256(path) != item['sha256']:
        raise ValueError('Exact source artifact differs or exceeds size budget')
    return path


def tar_member(item, member, cache=None):
    safe_relative(member)
    path = checked_artifact(item, cache)
    with tarfile.open(path) as archive:
        matches = [m for m in archive if m.name == member]
        if len(matches) != 1 or not matches[0].isfile() or matches[0].size > 8 * 1024**2:
            raise ValueError('Missing, duplicate, nonregular or oversized archive member')
        return archive.extractfile(matches[0]).read()


def sandbox_program(binary):
    if not binary:
        raise RuntimeError('Pinned sandbox required for native source extraction')
    binary = regular(binary)
    policy = json.loads(SANDBOX_POLICY.read_text())
    if sha256(binary) != policy['sandbox']['binarySha256']:
        raise ValueError('Unreviewed sandbox binary')
    return str(binary)


def dsc_source(inputs, work, binary, cache=None):
    """No source package build/hooks: hash-checked unpacking in a networkless root."""
    bwrap = sandbox_program(binary)
    source = work / 'inputs'
    source.mkdir()
    controls = []
    for item in inputs:
        path = checked_artifact(item, cache)
        dest = source / Path(item['path']).name
        if dest.exists():
            raise ValueError('Duplicate source artifact name')
        shutil.copyfile(path, dest)
        if sha256(dest) != item['sha256']:
            raise ValueError('Source artifact changed while copying')
        if dest.suffix == '.dsc':
            controls.append(dest.name)
    if len(controls) != 1:
        raise ValueError('Exactly one DSC required')
    out = work / 'unpack'
    out.mkdir()
    command = [bwrap, '--unshare-all', '--new-session', '--die-with-parent', '--cap-drop', 'ALL',
        '--clearenv', '--setenv', 'PATH', '/usr/bin:/bin', '--setenv', 'HOME', '/tmp',
        '--setenv', 'LC_ALL', 'C.UTF-8', '--setenv', 'QUILT_PATCH_OPTS', '--fuzz=0',
        '--ro-bind', '/usr', '/usr', '--symlink', 'usr/bin', '/bin',
        '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
        '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp',
        '--ro-bind', str(source), '/inputs', '--bind', str(out), '/work', '--chdir', '/work',
        '/usr/bin/dpkg-source', '--no-check', '--no-copy', '-x', '/inputs/' + controls[0], 'source']
    # --no-check avoids trying unavailable signing keys. Complete artifacts were
    # SHA-256 checked above. This does NOT assert renewed signature verification.
    result = run(command, cwd=work, timeout=60)
    write_private(work / 'extraction.log', result.stdout.decode(errors='replace') + result.stderr.decode(errors='replace'))
    return out / 'source'


def replay(recipe, binary=None, capture=False, prepare=None, artifact_cache=None):
    validate_policy({'schemaVersion': 1, 'recipes': [recipe]})
    if recipe.get('approval') != 'historical-reconstruction-only' or recipe.get('deployPermission') is not False:
        raise ValueError('Missing reconstruction review or excess authority')
    for file in recipe['reviewBasis']:
        repo_file(file)
    patches = recipe['sequence']
    if not patches or len({p['path'] for p in patches}) != len(patches):
        raise ValueError('Empty or duplicate sequence')
    for p in patches:
        if sha256(repo_file(p['path'])) != p['sha256']:
            raise ValueError('Patch drift')
    if shutil.disk_usage('/tmp').free < 2 * 1024**3:
        raise RuntimeError('Insufficient scratch-space headroom')
    audit = load_source_audit()
    with tempfile.TemporaryDirectory(prefix='utilibre-archive-repair-', dir='/tmp') as temp:
        work = Path(temp)
        candidate = work / 'candidate'
        audit.git(ROOT, 'init', '--bare', str(candidate))
        env = {'GIT_INDEX_FILE': str(work / 'index')}
        audit.git(candidate, 'read-tree', '--empty', env=env)
        kind = recipe['input']['kind']
        unpacked = None
        if kind == 'dsc':
            unpacked = dsc_source(recipe['input']['artifacts'], work, binary, artifact_cache)
        paths = recipe['files']
        if not paths or len({f['path'] for f in paths}) != len(paths):
            raise ValueError('Missing or duplicate file scope')
        for f in paths:
            name = safe_relative(f['path'])
            if kind == 'tar-members':
                data = tar_member(recipe['input']['artifacts'][f.get('artifact', 0)], f['member'], artifact_cache)
            elif kind == 'dsc':
                data = regular(unpacked / name).read_bytes()
            elif kind == 'git':
                src = recipe['input']['repository']
                if audit.git(src, 'remote', 'get-url', 'origin').decode().strip() != recipe['input']['origin']:
                    raise ValueError('Git source origin mismatch')
                data = audit.git(src, 'show', recipe['input']['revision'] + ':' + name)
            else:
                raise ValueError('Unsupported input adapter')
            if len(data) > 8 * 1024**2:
                raise ValueError('Oversized source file')
            oid = run(['git', '-C', str(candidate), 'hash-object', '-w', '--stdin'], env=env, input_bytes=data).stdout.decode().strip()
            audit.git(candidate, 'update-index', '--add', '--cacheinfo', '100644', oid, name, env=env)
        initial = audit.git(candidate, 'write-tree', env=env).decode().strip()
        if recipe['input'].get('state') == 'already-patched':
            if recipe.get('priorPatches'):
                raise ValueError('Ambiguous patched source prerequisites')
            # A published modified native DSC is itself a supported immutable
            # input. Reverse/replay proves the retained adaptation, not an
            # independently reproduced original upstream/vendor build.
            for p in reversed(patches):
                flags = ['--unidiff-zero'] if p.get('zeroContext') else []
                audit.git(candidate, 'apply', '--cached', '--reverse', '--check', *flags, str(repo_file(p['path'])), env=env)
                audit.git(candidate, 'apply', '--cached', '--reverse', *flags, str(repo_file(p['path'])), env=env)
        # Explicit prerequisite patch artifacts, including vendor backports,
        # cannot be supplied as commands or resolved from moving URLs.
        for i, prerequisite in enumerate(recipe.get('priorPatches', [])):
            data = tar_member(prerequisite['artifact'], prerequisite['member'], artifact_cache) if 'member' in prerequisite else checked_artifact(prerequisite, artifact_cache).read_bytes()
            local = work / f'prior-{i}.patch'
            local.write_bytes(data)
            audit.git(candidate, 'apply', '--cached', '--check', str(local), env=env)
            audit.git(candidate, 'apply', '--cached', str(local), env=env)
        base = audit.git(candidate, 'write-tree', env=env).decode().strip()
        engine = recipe.get('patchEngine', 'git')
        if engine == 'gnu-patch':
            tree = work / 'patch-worktree'
            tree.mkdir()
            for f in paths:
                dest = tree / f['path']
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(audit.git(candidate, 'show', base + ':' + f['path'], env=env))
            for p in patches:
                args = ['patch', '--batch', '--fuzz=0', '--forward', '-p1', '-i', str(repo_file(p['path']))]
                run([*args, '--dry-run'], cwd=tree)
                run(args, cwd=tree)
            actual = {str(f.relative_to(tree)) for f in tree.rglob('*') if f.is_file()}
            if actual != {f['path'] for f in paths}:
                raise ValueError('Native patch created unexpected files')
            for f in paths:
                data = regular(tree / f['path']).read_bytes()
                oid = run(['git', '-C', str(candidate), 'hash-object', '-w', '--stdin'], env=env, input_bytes=data).stdout.decode().strip()
                audit.git(candidate, 'update-index', '--cacheinfo', '100644', oid, f['path'], env=env)
        elif engine == 'git':
            for p in patches:
                flags = ['--unidiff-zero'] if p.get('zeroContext') else []
                audit.git(candidate, 'apply', '--cached', '--check', *flags, str(repo_file(p['path'])), env=env)
                audit.git(candidate, 'apply', '--cached', *flags, str(repo_file(p['path'])), env=env)
        else:
            raise ValueError('Unreviewed patch engine')
        final = audit.git(candidate, 'write-tree', env=env).decode().strip()
        names = sorted(f['path'] for f in paths)
        changed = audit.git(candidate, 'diff-tree', '--no-commit-id', '--name-only', '-r', '-z', base, final, env=env).decode().rstrip('\0').split('\0')
        if sorted(changed) != names:
            raise ValueError('Unexpected changed-file scope')
        observed = {'inputTree': initial, 'baselineTree': base, 'candidateTree': final,
            'before': audit.file_states(candidate, base, names, env), 'after': audit.file_states(candidate, final, names, env)}
        if not capture and recipe.get('expected') != observed:
            raise ValueError('Exact baseline or output differs from review')
        if recipe.get('sourceCheck'):
            if sha256(repo_file('portal/node_modules/typescript/lib/typescript.js')) != recipe['sourceCheck']['compilerSha256']:
                raise ValueError('Source correspondence compiler changed without review')
            # This fixed compiler adapter parses/transpiles but never loads the
            # upstream application or evaluates its output. No general hooks.
            with tempfile.TemporaryDirectory(prefix='utilibre-grist-source-', dir='/tmp') as directory:
                before, after = Path(directory) / 'before.ts', Path(directory) / 'after.ts'
                before.write_bytes(audit.git(candidate, 'show', base + ':app/server/lib/ActiveDoc.ts', env=env))
                after.write_bytes(audit.git(candidate, 'show', final + ':app/server/lib/ActiveDoc.ts', env=env))
                run(['node', str(repo_file(recipe['sourceCheck']['adapter'])), str(before), str(after)], timeout=20)
        if engine == 'gnu-patch':
            for p in reversed(patches):
                args = ['patch', '--batch', '--fuzz=0', '--reverse', '-p1', '-i', str(repo_file(p['path']))]
                run([*args, '--dry-run'], cwd=tree)
                run(args, cwd=tree)
            if any(sha256(tree / f['path']) != f['sha256'] for f in observed['before']):
                raise ValueError('Native sequence reversal mismatch')
        else:
            for p in reversed(patches):
                flags = ['--unidiff-zero'] if p.get('zeroContext') else []
                audit.git(candidate, 'apply', '--cached', '--reverse', '--check', *flags, str(repo_file(p['path'])), env=env)
                audit.git(candidate, 'apply', '--cached', '--reverse', *flags, str(repo_file(p['path'])), env=env)
            if audit.git(candidate, 'write-tree', env=env).decode().strip() != base:
                raise ValueError('Sequence reversal mismatch')
        if prepare:
            for f in observed['after']:
                dest = prepare / 'files' / f['path']
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(audit.git(candidate, 'show', final + ':' + f['path'], env=env))
            write_private(prepare / 'candidate.json', json.dumps({'recipe': recipe, 'observed': observed,
                'build': 'not-run', 'deploymentPermission': False}, indent=2) + '\n')
        return observed


def verify_all(binary, evidence, artifact_cache=None):
    policy = validate_policy(json.loads(POLICY.read_text()))
    results = []
    for recipe in policy['recipes']:
        try:
            replay(recipe, binary, artifact_cache=artifact_cache)
            results.append({'id': recipe['id'], 'patches': [p['path'] for p in recipe['sequence']],
                'status': 'source-replay-verified', 'behavior': 'separate-required-gate',
                'sourceCorrespondence': 'passed' if recipe.get('sourceCheck') else 'not-applicable',
                'deployPermission': False})
        except (OSError, ValueError, RuntimeError, KeyError) as error:
            write_private(evidence / (recipe['id'] + '.failure.log'), str(error) + '\n' +
                getattr(error, 'stderr', b'').decode(errors='replace'))
            results.append({'id': recipe['id'], 'patches': [p['path'] for p in recipe['sequence']],
                'status': 'failed', 'reason': str(error), 'deployPermission': False})
    return results, policy['dispositions']
