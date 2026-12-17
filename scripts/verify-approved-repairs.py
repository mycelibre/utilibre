#!/usr/bin/env python3
"""Offline, read-only replay of reviewed Utilibre repair recipes.

This is a stricter companion to audit-source-patches.py, which still covers
the full historical patch ledger. It never deploys, resolves dependencies,
contacts upstreams or sends mail. Explicit --native-artifacts may create bounded,
disposable containers; it never modifies production containers.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from repair_runtime import run, repo_file, write_private, private_output, sha256
from repair_checks import verify_all, verify_images
from repair_archive_inputs import verify_all as verify_extra, POLICY as EXTRA_POLICY

ROOT = Path(__file__).resolve().parents[1]
POLICY = ROOT / 'deployment/maintenance/approved-repairs.v1.json'
LEDGER = ROOT / 'deployment/source-patches.json'
DELIVERY = ROOT / 'deployment/community/delivery-checklist.json'
HEX = re.compile(r'^[0-9a-f]{64}$')
REV = re.compile(r'^[0-9a-f]{40}$')
ID = re.compile(r'^[a-z0-9][a-z0-9-]*$')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def path_in_repo(value):
    return repo_file(value)


def source_relative(value):
    if (not isinstance(value, str) or not value or '\\' in value
            or Path(value).is_absolute() or any(part in ('', '.', '..') for part in value.split('/'))):
        raise ValueError('Invalid source-relative path')
    return value


def checked(cmd, *, cwd=ROOT, env=None, timeout=20, input_bytes=None):
    if cmd[0] == 'git':
        cmd = ['git', '-c', 'core.hooksPath=/dev/null', '-c', f'safe.directory={Path(cwd).resolve()}', *cmd[1:]]
    return run(cmd, cwd=cwd, env=env, timeout=timeout, input_bytes=input_bytes).stdout


def validate(policy):
    if policy.get('schemaVersion') != 1 or not isinstance(policy.get('recipes'), list):
        raise ValueError('Unsupported repair policy schema')
    prerequisites = policy.get('testPrerequisites', {})
    if (prerequisites.get('adapter') != 'deployment/toolbox/check-token-candidate.mjs'
            or digest(path_in_repo(prerequisites['adapter']).read_bytes()) != prerequisites.get('adapterSha256')
            or json.loads((ROOT / 'portal/node_modules/typescript/package.json').read_text()).get('version')
               != prerequisites.get('typescriptVersion')):
        raise ValueError('Pinned regression adapter/compiler prerequisite changed')
    ledger = json.loads(LEDGER.read_text())
    ids = set()
    for recipe in policy['recipes']:
        if not isinstance(recipe, dict) or not ID.fullmatch(recipe.get('id', '')) or recipe['id'] in ids:
            raise ValueError('Invalid or repeated repair identity')
        ids.add(recipe['id'])
        if recipe.get('approval') != 'approved-for-isolated-replay' or recipe.get('deployPermission') is not False:
            raise ValueError('Recipe lacks review approval or exceeds audit authority')
        if not isinstance(recipe.get('reviewBasis'), list) or not recipe['reviewBasis']:
            raise ValueError('Recipe lacks reviewed existing-state evidence')
        for basis in recipe['reviewBasis']:
            path_in_repo(basis)
        if recipe.get('network') != 'none' or recipe.get('implementation', {}).get('prerequisites') != []:
            raise ValueError('This offline adapter supports no network or prerequisite patches')
        if recipe.get('testAdapter') not in ('ittools-token-v1', 'omnitools-password-v1',
                                             'root-compose-hardening-v1'):
            raise ValueError('Unreviewed test adapter')
        if not isinstance(recipe.get('files'), list) or not recipe['files']:
            raise ValueError('Missing permitted file set')
        for item in recipe['files']:
            source_relative(item['path'])
            path_in_repo(item['path']) if recipe['testAdapter'] == 'root-compose-hardening-v1' else None
            if not all(HEX.fullmatch(item.get(k, '')) for k in ('beforeSha256', 'afterSha256')):
                raise ValueError('Invalid file hash')
        implementation = recipe['implementation']
        if not HEX.fullmatch(implementation.get('sha256', '')):
            raise ValueError('Invalid implementation hash')
        if implementation['kind'] not in ('patch', 'native-config-invariant'):
            raise ValueError('Unreviewed implementation kind')
        if recipe['testAdapter'] in ('ittools-token-v1', 'omnitools-password-v1') and implementation['kind'] != 'patch':
            raise ValueError('Patch adapter mismatch')
        if recipe['testAdapter'] in ('ittools-token-v1', 'omnitools-password-v1') and len(recipe['files']) != 1:
            raise ValueError('Generator adapter requires one reviewed source file')
        if implementation['kind'] == 'patch' and not any(
                item.get('patch') == implementation['path']
                and item.get('revision') == recipe['input'].get('revision')
                and item.get('source') == recipe['input'].get('localRepository')
                and item.get('prerequisites') == implementation['prerequisites']
                for item in ledger):
            raise ValueError('Patch recipe is not backed by the existing reviewed ledger')
        if recipe['testAdapter'] == 'root-compose-hardening-v1' and implementation['kind'] != 'native-config-invariant':
            raise ValueError('Configuration adapter mismatch')
        path_in_repo(implementation['path'])
    return policy


def verify_patch(recipe):
    source = recipe['input']
    if not REV.fullmatch(source.get('revision', '')):
        raise ValueError('Unpinned source revision')
    repo = Path(source['localRepository'])
    if not repo.is_dir() or not (repo / '.git').exists():
        raise ValueError('Pinned local source repository unavailable')
    origin = checked(['git', 'remote', 'get-url', 'origin'], cwd=repo).decode().strip()
    if origin != source['origin']:
        raise ValueError('Source origin mismatch')
    revision = checked(['git', 'rev-parse', source['revision'] + '^{commit}'], cwd=repo).decode().strip()
    if revision != source['revision']:
        raise ValueError('Source revision mismatch')
    implementation = recipe['implementation']
    patch = path_in_repo(implementation['path'])
    if digest(patch.read_bytes()) != implementation['sha256']:
        raise ValueError('Patch bytes changed without review')
    allowed = {item['path'] for item in recipe['files']}
    changed = {line.split('\t', 2)[2] for line in
               checked(['git', 'apply', '--numstat', str(patch)], cwd=repo).decode().splitlines()}
    if changed != allowed:
        raise ValueError('Patch changes files outside the approved scope')
    for item in recipe['files']:
        baseline = checked(['git', 'show', f"{revision}:{item['path']}"], cwd=repo)
        if digest(baseline) != item['beforeSha256']:
            raise ValueError('Baseline file does not match the approved bytes')
    if shutil.disk_usage('/tmp').free < 2 * 1024**3:
        raise RuntimeError('Insufficient disposable-space headroom')
    with tempfile.TemporaryDirectory(prefix='utilibre-repair-', dir='/tmp') as temporary:
        # A separate local clone puts Git's object writes in /tmp. The source
        # repository and its index/worktree remain untouched even when the
        # original mount is read-only.
        candidate_repo = Path(temporary) / 'source'
        checked(['git', 'init', '--bare', str(candidate_repo)], timeout=30)
        objects = checked(['git', 'rev-parse', '--path-format=absolute', '--git-path', 'objects'], cwd=repo).decode().strip()
        if ':' in objects or '\n' in objects:
            raise ValueError('Unsupported source object-store path')
        index = str(Path(temporary) / 'index')
        env = {'GIT_INDEX_FILE': index, 'GIT_ALTERNATE_OBJECT_DIRECTORIES': objects}
        checked(['git', 'read-tree', revision], cwd=candidate_repo, env=env)
        checked(['git', 'apply', '--cached', '--check', str(patch)], cwd=candidate_repo, env=env)
        checked(['git', 'apply', '--cached', str(patch)], cwd=candidate_repo, env=env)
        actual = set(checked(['git', 'diff', '--cached', '--name-only', revision], cwd=candidate_repo, env=env).decode().splitlines())
        if actual != allowed:
            raise ValueError('Candidate changed an unapproved file')
        for item in recipe['files']:
            candidate = checked(['git', 'show', ':' + item['path']], cwd=candidate_repo, env=env)
            if digest(candidate) != item['afterSha256']:
                raise ValueError('Candidate output does not match the approved postcondition')
            candidate_path = Path(temporary) / 'candidate.ts'
            candidate_path.write_bytes(candidate)
            baseline = checked(['git', 'show', f"{revision}:{item['path']}"], cwd=repo)
            baseline_path = Path(temporary) / 'baseline.ts'
            baseline_path.write_bytes(baseline)
        # The existing source adaptation is checked against actual behavior,
        # not merely whether Git accepted the patch.
        adapter = ROOT / 'deployment/toolbox/check-token-candidate.mjs'
        kind = 'ittools' if recipe['testAdapter'] == 'ittools-token-v1' else 'omnitools'
        test_env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin'), 'HOME': temporary}
        test = checked(['node', str(adapter), str(candidate_path), kind], env=test_env, timeout=15)
        baseline_result = run(['node', str(adapter), str(baseline_path), kind], cwd=ROOT,
                              env=test_env, timeout=15, accepted=(0, 2))
        if baseline_result.returncode != 2 or b'INSECURE_BASELINE' not in baseline_result.stderr:
            raise RuntimeError('The baseline did not fail for the intended token-generation defect')
        checked(['git', 'apply', '--cached', '--reverse', '--check', str(patch)], cwd=candidate_repo, env=env)
        current = (repo / recipe['files'][0]['path']).read_bytes()
        current_state = 'already-correct' if digest(current) == recipe['files'][0]['afterSha256'] else 'not-the-approved-output'
        return {'status': 'replay-verified', 'baselineRegression': 'failed-as-expected',
                'candidateRegression': 'passed', 'candidateMessage': test.decode().strip(),
                'currentSourceState': current_state, 'candidateTree': checked(['git', 'write-tree'], cwd=candidate_repo, env=env).decode().strip()}


def verify_compose(recipe):
    file = path_in_repo(recipe['input']['path'])
    approved = recipe['input']['sha256']
    if digest(file.read_bytes()) != approved or approved != recipe['implementation']['sha256']:
        raise ValueError('Shared Compose configuration changed without review')
    env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin'), 'HOME': '/tmp',
           'PRIVATE_BIND_IP': '10.0.0.1', 'ANUBIS_PUBLIC_HOST': 'redlib.example.invalid',
           'PUBLIC_SEARCH_URL': 'https://search.example.invalid',
           'SEARXNG_SECRET': 'synthetic-not-a-secret'}
    rendered = json.loads(checked(['docker', 'compose', '--env-file', '/dev/null',
                                   '-f', str(file), 'config', '--format', 'json'],
                                  env=env, timeout=20))
    for name in ('portal', 'searxng'):
        service = rendered.get('services', {}).get(name, {})
        if 'no-new-privileges:true' not in service.get('security_opt', []) or 'ALL' not in service.get('cap_drop', []):
            raise ValueError(f'{name} lost the shared hardening rule')
    if rendered['services']['portal'].get('read_only') is not True:
        raise ValueError('Portal root filesystem is no longer read-only')
    return {'status': 'invariant-verified', 'baselineRegression': 'not-applicable',
            'candidateRegression': 'passed', 'currentSourceState': 'already-correct'}


def norm(name):
    return re.sub('[^a-z0-9]', '', re.sub(r'-utilibre(?:-p[0-9]+)?$', '', name.lower()))


def inventory(recipes, results):
    delivery = json.loads(DELIVERY.read_text())
    ledger = json.loads(LEDGER.read_text())
    rows = {}
    # Reuse the canonical catalogue and existing operational-provider inventory,
    # rather than assuming the oldest delivery checklist covers the installation.
    providers = json.loads(checked(['node', '--input-type=module', '-e',
        "import {reviewedFossProviders} from './portal/src/catalog/upstreams.ts';"
        "console.log(JSON.stringify(reviewedFossProviders))"]).decode())
    providers.update(json.loads((ROOT / 'deployment/maintenance/operational-providers.json').read_text()))
    for name, provider in providers.items():
        rows[norm(name)] = {'name': name, 'recordedStatus': provider.get('reviewStatus', 'unknown') + '; runtime unverified',
            'currentState': 'unverified', 'patches': [], 'approvedRecipes': [],
            'sourceOrigin': provider.get('sourceUrl'), 'recordedSource': provider.get('reviewedSourceUrl'),
            'artifactReference': provider.get('artifactReference'),
            'version': provider.get('installedVersion'), 'implementation': provider.get('integration'),
            'evidence': provider.get('reviewDocument')}
    for name in delivery['lastVerifiedPublicServices']:
        row = rows.setdefault(norm(name), {'name': name, 'patches': [], 'approvedRecipes': []})
        row['deliveryStatus'] = 'historically-public; not a runtime assertion'
        row.setdefault('recordedStatus', 'unknown')
    for patch in ledger:
        name = Path(patch['source']).name
        key = norm(name)
        row = rows.setdefault(key, {'name': name, 'recordedStatus': 'unknown',
                                    'patches': [], 'approvedRecipes': []})
        patch_file = ROOT / patch['patch']
        source_repo = Path(patch['source'])
        try:
            origin = checked(['git', 'remote', 'get-url', 'origin'], cwd=source_repo).decode().strip()
            revision_present = checked(['git', 'rev-parse', patch['revision'] + '^{commit}'],
                                       cwd=source_repo).decode().strip() == patch['revision']
        except (OSError, RuntimeError, KeyError):
            origin, revision_present = None, False
        row['patches'].append({'path': patch['patch'], 'revision': patch.get('revision'),
                               'sourceOrigin': origin, 'revisionPresentLocally': revision_present,
                               'patchSha256': digest(patch_file.read_bytes()) if patch_file.is_file() else None,
                               'strictRecipe': 'exact source lock; service behavior separately required'})
    # Tracked Compose declarations extend the discovered set to unpatched apps,
    # databases, gateways and helpers. An image variable is not an immutable
    # artifact and a declaration is not evidence that a service is running.
    tracked = checked(['git', 'ls-files', '--', 'compose.yaml', 'deployment', 'config']).decode().splitlines()
    ledger_paths = {entry['patch'] for entry in ledger}
    extra = json.loads(EXTRA_POLICY.read_text())
    extra_paths = {p['path']: r for r in extra['recipes'] for p in r['sequence']}
    dispositions = {r['patch']: r for r in extra['dispositions']}
    for name in tracked:
        if name.endswith('.patch') and name not in ledger_paths:
            # These patches may be native-package or later fixes. Never drop them
            # from inventory merely because the older source ledger omitted them.
            key = 'unregistered-patch:' + name
            rows[key] = {'name': name, 'recordedStatus': 'unregistered patch; review original build procedure',
                'patches': [{'path': name, 'patchSha256': digest((ROOT / name).read_bytes()),
                             'strictRecipe': 'missing ledger baseline/sequence'}], 'approvedRecipes': [],
                'sourceOrigin': None, 'currentState': 'unknown'}
            if name in extra_paths:
                recipe = extra_paths[name]
                rows[key].update(recordedStatus='reviewed archive/vendor reconstruction; runtime unverified',
                    extraRecipe=recipe['id'], affectedComponent=recipe['component'],
                    inputKind=recipe['input']['kind'], reviewBasis=recipe['reviewBasis'])
            elif name in dispositions:
                rows[key].update(recordedStatus=dispositions[name]['status'], disposition=dispositions[name],
                                 replayRequired=dispositions[name]['status'] == 'pending-exact-replay')
    for name in tracked:
        if not re.search(r'(^|/)compose[^/]*\.ya?ml$', name):
            continue
        text = (ROOT / name).read_text()
        in_services, service, image = False, None, None
        for line in [*text.splitlines(), 'END:']:
            if line == 'services:':
                in_services, service = True, None
                continue
            if in_services and line and not line.startswith((' ', '#')):
                if service:
                    key = norm(service)
                    row = rows.setdefault(key, {'name': service, 'recordedStatus': 'unknown',
                                                'patches': [], 'approvedRecipes': []})
                    row.setdefault('composeDeclarations', []).append({'file': name, 'image': image})
                in_services, service = False, None
            if not in_services:
                continue
            match = re.match(r'^  ([a-zA-Z0-9_-]+):\s*$', line)
            if match:
                if service:
                    key = norm(service)
                    row = rows.setdefault(key, {'name': service, 'recordedStatus': 'unknown',
                                                'patches': [], 'approvedRecipes': []})
                    row.setdefault('composeDeclarations', []).append({'file': name, 'image': image})
                service, image = match.group(1), None
            elif service:
                match = re.match(r'^    image:\s*["\']?([^"\' #]+)', line)
                if match:
                    image = match.group(1)
    for recipe in recipes:
        key = norm(recipe['component'])
        row = rows.setdefault(key, {'name': recipe['component'], 'recordedStatus': 'shared component',
                                    'patches': [], 'approvedRecipes': []})
        row['approvedRecipes'].append(recipe['id'])
    host_policy = json.loads((ROOT / 'deployment/maintenance/protected-host-packages.json').read_text())
    for package, release in host_policy['packages'].items():
        rows['host-package:' + package] = {'name': 'host-package:' + package,
            'recordedStatus': 'protected native package; runtime unverified', 'patches': [],
            'approvedRecipes': [], 'releaseProcedure': 'deployment/maintenance/' + release,
            'policyPath': 'deployment/maintenance/protected-host-packages.json',
            'releasePermission': False, 'execution': 'not-replayed: host mutation requires separate approval'}
    result_by_id = {item['id']: item for item in results}
    for row in rows.values():
        approved = row['approvedRecipes']
        row['recipeCaptured'] = bool(approved)
        row['replayVerified'] = bool(approved) and all(
            result_by_id[item]['status'] in ('replay-verified', 'invariant-verified') for item in approved)
        row['behavioralVerification'] = ('isolated candidate only' if any(
            item in approved for item in ('it-tools-secure-token-20261008',
                                         'omnitools-secure-password-20261008'))
            else 'not assessed by strict replay')
        row['securityAssessment'] = 'not assessed per application by this workflow'
        row['readyForApproval'] = False
    return sorted(rows.values(), key=lambda row: row['name'])


def assess_security(path, freshness_hours):
    if path is None:
        return {'status': 'not-assessed', 'reason': 'Security scanning is separate and not run by this offline repair audit.'}
    try:
        report = json.loads(Path(path).read_text())
        if not isinstance(report, dict) or not isinstance(report.get('images'), list):
            raise ValueError('Malformed scanner report')
        completed = datetime.fromisoformat(report['completedAt'].replace('Z', '+00:00'))
        db_time = datetime.fromisoformat(report['database']['updatedAt'].replace('Z', '+00:00'))
        now = datetime.now(timezone.utc)
        age = (now - db_time).total_seconds() / 3600
        scan_age = (now - completed).total_seconds() / 3600
        if age < 0 or age > freshness_hours or scan_age < 0 or scan_age > freshness_hours:
            state = 'stale'
        elif (report.get('status') != 'checked' or not report['images']
              or len(report['images']) != report.get('expectedImages')
              or any(row.get('status') != 'checked' for row in report['images'])
              or report.get('host', {}).get('status') != 'checked'
              or not report.get('host', {}).get('packages')
              or not isinstance(report.get('sources'), list)
              or any(row.get('status') != 'checked' for row in report['sources'])):
            state = 'incomplete'
        else:
            state = 'fresh-report-only'
        return {'status': state, 'scanner': report.get('scanner'), 'completedAt': completed.isoformat(),
                'advisoryUpdatedAt': db_time.isoformat(), 'freshnessHours': freshness_hours,
                'archivedReplay': 'not-established: scanner report lacks a bound advisory DB content hash'}
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        return {'status': 'failed', 'reason': type(error).__name__ + ': scanner evidence missing or malformed'}


def candidate_assessments(bindings):
    spec = importlib.util.spec_from_file_location('repair_assessment', ROOT / 'scripts/assess-repair-candidate.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    results = []
    for binding in bindings:
        component, separator, path = binding.partition('=')
        if not separator or not ID.fullmatch(component) or not path:
            raise ValueError('Expected component=/private/path/assessment.json')
        try:
            result = module.inspect_assessment(path)
        except (OSError, ValueError, RuntimeError, KeyError, TypeError) as error:
            result = {'status': 'failed', 'reason': str(error), 'releaseApproval': False}
        results.append({'component': component, **result})
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report-dir', help='Output directory outside the repository; defaults to a new /tmp directory')
    parser.add_argument('--security-report', help='Read an existing scanner report; never invoke a scanner')
    parser.add_argument('--candidate-assessment', action='append', default=[],
                        help='Bind existing isolated evidence: component=/private/path/assessment.json; never scans')
    parser.add_argument('--sandbox-binary', type=Path, help='Reviewed bwrap for namespace-isolated regressions/native extraction')
    parser.add_argument('--artifact-cache', type=Path, help='Optional source archives named by their exact SHA-256; never downloaded automatically')
    parser.add_argument('--native-artifacts', action='store_true', help='Explicit isolated Docker tests of pinned local images; never production containers')
    parser.add_argument('--freshness-hours', type=int, default=48)
    parser.add_argument('--require-complete', action='store_true',
                        help='Fail if inventory-wide behavior/security coverage is incomplete; never grants deployment')
    args = parser.parse_args()
    if args.freshness_hours < 1 or args.freshness_hours > 168:
        parser.error('Freshness must be between 1 and 168 hours')
    policy = validate(json.loads(POLICY.read_text()))
    output = private_output(args.report_dir) if args.report_dir else Path(tempfile.mkdtemp(prefix='utilibre-repair-report-', dir='/tmp'))
    patch_report = output / 'patches.json'
    try:
        patch_process = run(['python3', str(ROOT / 'scripts/audit-source-patches.py'), '--report', str(patch_report)],
                            timeout=180, accepted=(0, 1))
        patch_failed = bool(patch_process.returncode)
        patch_results = json.loads(patch_report.read_text())
    except (OSError, ValueError, RuntimeError) as error:
        patch_failed = True
        patch_results = {'lockSha256': None, 'releaseApproval': False, 'checks': [
            {'patch': r['patch'], 'applies': False, 'reversible': False,
             'failure': 'Required patch audit failed or produced no valid report'}
            for r in json.loads(LEDGER.read_text())]}
        write_private(output / 'patch-audit.failure.log', str(error) + '\n' +
            getattr(error, 'stderr', b'').decode(errors='replace'))
    offline_checks = verify_all(output, args.sandbox_binary)
    extra_checks, extra_dispositions = verify_extra(args.sandbox_binary, output, args.artifact_cache)
    pending = [row for row in extra_dispositions if row['status'] == 'pending-exact-replay']
    artifact_checks = verify_images(policy['artifactChecks'], output) if args.native_artifacts else []
    results = []
    for recipe in policy['recipes']:
        try:
            result = verify_patch(recipe) if recipe['implementation']['kind'] == 'patch' else verify_compose(recipe)
        except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
            if hasattr(error, 'stderr'):
                write_private(output / (recipe['id'] + '.failure.log'),
                    str(error) + '\n' + error.stdout.decode(errors='replace') + error.stderr.decode(errors='replace'))
            result = {'status': 'blocked', 'reason': type(error).__name__ + ': ' + str(error)}
        results.append({'id': recipe['id'], 'component': recipe['component'], **result})
    applications = inventory(policy['recipes'], results)
    assessments = candidate_assessments(args.candidate_assessment)
    if any(not any(norm(row['name']) == norm(item['component']) for row in applications) for item in assessments):
        parser.error('Assessment component is not in discovered inventory')
    patch_by_path = {r['patch']: r for r in patch_results['checks']}
    extra_by_id = {r['id']: r for r in extra_checks}
    for application in applications:
        recorded = application['patches']
        application['sourceReplayCaptured'] = bool(recorded) and all(p['path'] in patch_by_path for p in recorded)
        application['sourceReplayVerified'] = bool(recorded) and all(
            patch_by_path.get(p['path'], {}).get('exactOutputVerified') is True for p in recorded)
        if application.get('extraRecipe'):
            application['sourceReplayCaptured'] = True
            application['sourceReplayVerified'] = extra_by_id[application['extraRecipe']]['status'] == 'source-replay-verified'
        application['strictRecipeCaptured'] = application['recipeCaptured']
        application['strictReplayVerified'] = application['replayVerified']
        application['recipeCaptured'] = application['strictRecipeCaptured'] or application['sourceReplayCaptured']
        application['replayVerified'] = application['recipeCaptured'] and (
            not application['strictRecipeCaptured'] or application['strictReplayVerified']) and (
            not application['sourceReplayCaptured'] or application['sourceReplayVerified'])
        application['offlineChecks'] = [r['id'] for r in offline_checks
            if any(norm(component) == norm(application['name']) for component in r['components'])]
        application['nativeArtifactChecks'] = [r['id'] for r in artifact_checks if norm(r['component']) == norm(application['name'])]
        application['candidateAssessments'] = [r for r in assessments if norm(r['component']) == norm(application['name'])]
        application['behavioralVerificationComplete'] = False
        application['securityAssessmentComplete'] = False
        # Source reproduction and a partial unit suite never establish an entire
        # service's behavior, current availability or deployment authorization.
        application['readyForApproval'] = False
    security = assess_security(args.security_report, args.freshness_hours)
    report = {'schemaVersion': 1, 'policyVersion': policy['policyVersion'],
              'completedAt': datetime.now(timezone.utc).isoformat(),
              'scope': 'offline isolated replay; no deployment approval',
              'releaseApproval': False,
              'securityClearance': False,
              'recipes': results, 'inventory': applications,
              'sourceReplay': patch_results, 'offlineChecks': offline_checks,
              'extraSourceReplay': extra_checks, 'patchDispositions': extra_dispositions,
              'nativeArtifactChecks': artifact_checks,
              'candidateAssessments': assessments,
              'coverageCounts': {
                  'pendingExactReplayPatches': len(pending),
                  'inventoriedRows': len(applications),
                  'recipeCapturedRows': sum(r['recipeCaptured'] for r in applications),
                  'replayVerifiedRows': sum(r['replayVerified'] for r in applications),
                  'behavioralVerificationCompleteRows': 0, 'securityAssessmentCompleteRows': 0,
                  'readyForApprovalRows': 0,
                  'note': 'Overlapping applications/components/evidence, not unique services. Component tests are separate.'},
              'identities': {'recipePolicy': sha256(POLICY), 'sourceLedger': sha256(LEDGER),
                  'sourceReplayLock': patch_results['lockSha256'],
                  'offlineCheckPolicy': sha256(ROOT / 'deployment/maintenance/offline-checks.v1.json'),
                  'extraSourcePolicy': sha256(EXTRA_POLICY),
                  'runner': sha256(Path(__file__)),
                  'adapters': {name: sha256(ROOT / 'scripts' / name) for name in (
                      'repair_runtime.py', 'repair_checks.py', 'repair_archive_inputs.py',
                      'audit-source-patches.py', 'assess-repair-candidate.py')},
                  'python': sys.version.split()[0],
                  'typescript': policy['testPrerequisites']['typescriptVersion'],
                  'portalLock': sha256(ROOT / 'portal/package-lock.json'),
                  'node': checked(['node', '--version']).decode().strip(),
                  'git': checked(['git', '--version']).decode().strip()},
              'legacyPatchRecords': len(json.loads(LEDGER.read_text())),
              'securityAssessment': security,
              'limitations': ['Historical delivery records do not prove current public status.',
                              'Source-lock replay is not build, behavior, security or deployment approval.',
                              'Archive/vendor source reconstruction does not establish a native package build or host release.',
                              'No production state, build-byte reproducibility, or live behavior is inferred.']}
    write_private(output / 'repair-audit.json', json.dumps(report, indent=2, sort_keys=True) + '\n')
    lines = ['# Offline repair audit', '', f"Policy: {report['policyVersion']}. No production changes.", '',
             f"Completed: {report['completedAt']}.", '',
             f"Discovered rows: {len(applications)}; legacy patch records: {report['legacyPatchRecords']}; approved strict recipes: {len(results)}.", '',
             '| Recipe | Component | Result |', '| --- | --- | --- |']
    lines += [f"| {row['id']} | {row['component']} | {row['status']} |" for row in results]
    lines += ['', f"Exact source replays: {sum(r.get('exactOutputVerified', False) for r in patch_results['checks'])}/{len(patch_results['checks'])}.",
              f"Additional archive/vendor recipes: {sum(r['status']=='source-replay-verified' for r in extra_checks)}/{len(extra_checks)}.",
              f"Pending exact replay: {len(pending)} patches. Superseded: {len(extra_dispositions)-len(pending)}.",
              f"Optional isolated native image checks: {sum(r['status']=='passed' for r in artifact_checks)}/{len(artifact_checks)}.",
              f"Isolated regression adapters: {sum(r['status']=='passed' for r in offline_checks)}/{len(offline_checks)}.", '',
              '| Inventory row | Source lock | Replay | Offline regression | Native artifact checks | Full behavior/security |',
              '| --- | --- | --- | --- | --- | --- |']
    states = {r['id']: r['status'] for r in [*offline_checks, *artifact_checks]}
    for row in applications:
        offline = ', '.join(f'{key}: {states[key]}' for key in row['offlineChecks']) or 'not assessed'
        native = ', '.join(f'{key}: {states[key]}' for key in row['nativeArtifactChecks']) or 'not assessed'
        lines.append(f"| {row['name']} | {row['sourceReplayCaptured']} | {row['sourceReplayVerified']} | {offline} | {native} | not complete |")
    lines += ['', f"Security assessment: {security['status']}. This does not grant release approval.", '',
              '| Candidate input assessment | Result | Findings | Freshness |', '| --- | --- | --- | --- |']
    lines += [f"| {r['component']} ({r.get('expectedType', 'unknown')}) | {r['status']} | {r.get('findingOccurrences', 'unknown')} | {r.get('freshness', 'unverified')} |" for r in assessments]
    lines += ['',
              'Uncaptured applications require exact inputs, permitted file sets, behavioral tests and operator review before strict replay.', '']
    write_private(output / 'repair-audit.md', '\n'.join(lines))
    print(json.dumps({'reportDir': str(output), 'inventoryRows': len(applications),
                      'legacyPatchRecords': report['legacyPatchRecords'],
                      'recipes': [{k: row[k] for k in ('id', 'status')} for row in results],
                      'exactPatchReplays': sum(r.get('exactOutputVerified', False) for r in patch_results['checks']),
                      'offlineChecksPassed': sum(r['status']=='passed' for r in offline_checks),
                      'extraRecipesPassed': sum(r['status']=='source-replay-verified' for r in extra_checks),
                      'security': security['status'], 'inventoryWideGate': 'blocked: behavior/security gaps'}))
    if (patch_failed or any(r['status'] != 'passed' for r in offline_checks)
            or any(r['status'] != 'source-replay-verified' for r in extra_checks)
            or any(r['status'] != 'passed' for r in artifact_checks)
            or any(r['status'] != 'no-findings-in-declared-scope' or r['freshness'] != 'fresh' for r in assessments)
            or any(row['status'] not in ('replay-verified', 'invariant-verified') for row in results)
            or (args.security_report and security['status'] != 'fresh-report-only')):
        raise SystemExit(1)
    if args.require_complete:
        raise SystemExit(2)


if __name__ == '__main__':
    main()
