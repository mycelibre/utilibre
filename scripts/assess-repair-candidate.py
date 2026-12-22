#!/usr/bin/env python3
"""Separate, offline Trivy assessment; never run production security-review.mjs.

Preserve local DB/engine inputs with capture; assess an explicit code manifest or
saved image only inside bubblewrap. Missing isolation is an error, not a fallback.
This script never downloads advisory data, invokes Docker, deploys or approves.
"""
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile

from repair_runtime import ROOT, private_output, run, sha256, write_private

POLICY = ROOT / 'deployment/maintenance/assessment-policy.v1.json'
DB_FILES = ('db/trivy.db', 'db/metadata.json', 'java-db/trivy-java.db', 'java-db/metadata.json')
MANIFESTS = {'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'Cargo.lock',
             'composer.lock', 'requirements.txt', 'poetry.lock', 'uv.lock', 'go.mod', 'go.sum'}


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'))


def regular(path):
    path = Path(path).absolute()
    if path.resolve() != path or not path.is_file():
        raise ValueError('Input must be a regular, nonlinked file')
    return path


def read_json(path):
    file = regular(path)
    if file.stat().st_size > 8 * 1024**2:
        raise ValueError('Oversized evidence')
    return json.loads(file.read_text())


def capture(cache, binary, output):
    policy = read_json(POLICY)
    binary = regular(binary)
    if sha256(binary) != policy['engine']['sha256']:
        raise ValueError('Scanner binary differs from pinned policy')
    inputs = [(name, regular(Path(cache) / name)) for name in DB_FILES]
    needed = sum(p.stat().st_size for _, p in inputs) + binary.stat().st_size
    if needed > 5 * 1024**3 or shutil.disk_usage(output.parent).free < needed + 2 * 1024**3:
        raise ValueError('Snapshot exceeds storage budget/headroom')
    before = {name: sha256(p) for name, p in inputs}
    for name, path in [*inputs, ('trivy', binary)]:
        dest = output / name
        dest.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        shutil.copyfile(path, dest)
        dest.chmod(0o500 if name == 'trivy' else 0o400)
    if sha256(output / 'trivy') != policy['engine']['sha256']:
        raise ValueError('Engine changed while capturing')
    # Detect an independently scheduled DB replacement during the copy.
    if any(sha256(p) != before[name] or sha256(output / name) != before[name] for name, p in inputs):
        raise ValueError('Advisory data changed while capturing; snapshot is invalid')
    metadata = read_json(output / 'db/metadata.json')
    manifest = {'schemaVersion': 1, 'engine': policy['engine'], 'policySha256': sha256(POLICY),
        'capturedAt': datetime.now(timezone.utc).isoformat(), 'files': before,
        'sourceUpdatedAt': metadata.get('UpdatedAt'), 'sourceDownloadedAt': metadata.get('DownloadedAt'),
        'rulePack': 'none; vulnerability-only', 'network': 'none', 'deploymentPermission': False}
    write_private(output / 'snapshot.json', json.dumps(manifest, indent=2, sort_keys=True) + '\n')
    return manifest


def verify_snapshot(snapshot):
    policy = read_json(POLICY)
    receipt = read_json(snapshot / 'snapshot.json')
    if (receipt.get('schemaVersion') != 1 or receipt.get('policySha256') != sha256(POLICY)
            or receipt.get('engine') != policy['engine'] or set(receipt.get('files', {})) != set(DB_FILES)):
        raise ValueError('Snapshot policy/coverage mismatch')
    if sha256(regular(snapshot / 'trivy')) != policy['engine']['sha256']:
        raise ValueError('Scanner identity mismatch')
    for name, digest in receipt['files'].items():
        if sha256(regular(snapshot / name)) != digest:
            raise ValueError('Advisory snapshot bytes changed')
    return receipt


def normalize(raw, expected_type):
    if not isinstance(raw, dict) or raw.get('SchemaVersion') != 2 or not isinstance(raw.get('Results'), list):
        raise ValueError('Malformed/unsupported Trivy result')
    findings, packages, types = [], 0, set()
    for result in raw['Results']:
        if not isinstance(result, dict) or not isinstance(result.get('Packages', []), list):
            raise ValueError('Malformed package inventory')
        types.add(result.get('Type'))
        packages += len(result.get('Packages', []))
        if not isinstance(result.get('Vulnerabilities', []), list):
            raise ValueError('Malformed finding inventory')
        for finding in result.get('Vulnerabilities', []):
            if not isinstance(finding, dict) or not all(isinstance(finding.get(k), str) and finding[k]
                    for k in ('VulnerabilityID', 'PkgName', 'InstalledVersion', 'Severity')):
                raise ValueError('Malformed finding')
            findings.append({k: finding.get(k) for k in ('VulnerabilityID', 'PkgName', 'InstalledVersion',
                'FixedVersion', 'Severity', 'Status', 'PrimaryURL', 'PkgPath')} | {
                'Target': result.get('Target'), 'Type': result.get('Type')})
    if not packages or (expected_type != 'image' and expected_type not in types):
        raise ValueError('Required ecosystem was not inventoried; no clean inference')
    if raw.get('Metadata', {}).get('OS') and not any(r.get('Class') == 'os-pkgs' and r.get('Packages') for r in raw['Results']):
        raise ValueError('OS detected but package coverage missing')
    # Keep all occurrences and severities. Ordering/CreatedAt alone are volatile.
    return {'packages': packages, 'findings': sorted(findings, key=canonical),
            'resultTypes': sorted(t for t in types if isinstance(t, str)),
            'status': 'findings-need-review' if findings else 'no-findings-in-declared-scope',
            'securityClearance': False, 'releaseApproval': False}


def sandbox_command(bwrap, snapshot, source, output, kind, scratch=None):
    temporary = ['--bind', str(scratch), '/tmp'] if scratch is not None else ['--tmpfs', '/tmp']
    command = [bwrap, '--unshare-all', '--new-session', '--die-with-parent', '--cap-drop', 'ALL',
        '--clearenv', '--setenv', 'HOME', '/tmp', '--setenv', 'GOMAXPROCS', '2',
        '--setenv', 'GOMEMLIMIT', '1GiB', '--proc', '/proc', '--dev', '/dev', *temporary,
        '--dir', '/cache', '--ro-bind', str(snapshot / 'trivy'), '/scanner',
        '--ro-bind', str(snapshot / 'db'), '/cache/db',
        '--ro-bind', str(snapshot / 'java-db'), '/cache/java-db',
        '--ro-bind', str(source), '/input', '--bind', str(output), '/output', '--chdir', '/tmp',
        '/scanner', 'image' if kind == 'image' else 'fs', '--disable-telemetry', '--skip-version-check',
        '--cache-dir', '/cache', '--cache-backend', 'memory', '--scanners', 'vuln', '--offline-scan',
        '--skip-db-update', '--skip-java-db-update', '--skip-check-update', '--skip-vex-repo-update',
        '--parallel', '1', '--timeout', '90s', '--list-all-pkgs', '--format', 'json',
        '--exit-code', '0', '--ignorefile', '/dev/null', '--config', '/dev/null',
        '--output', '/output/raw.json']
    # 0.75.0 exposes --include-dev-deps for filesystem lockfiles, not image.
    # Image analysis inventories installed packages, including installed dev tools.
    command += ['--input', '/input/artifact.tar'] if kind == 'image' else ['--include-dev-deps', '/input']
    return command


def stage_input(file, dest, kind, large_image_sha256=None):
    """Keep normal limits. Larger saved images require a digest and disk headroom."""
    limit = 1024**3 if kind == 'image' else 8 * 1024**2
    size = file.stat().st_size
    if large_image_sha256 is not None:
        if (kind != 'image' or not re.fullmatch('[a-f0-9]{64}', large_image_sha256)
                or size <= limit):
            raise ValueError('Large-image pin requires an image over 1 GiB and a SHA-256 digest')
        limit = 1536 * 1024**2
        if shutil.disk_usage(dest.parent).free < size + 8 * 1024**3:
            raise ValueError('Insufficient disk space for large image assessment')
    if size > limit:
        raise ValueError('Input exceeds bounded assessment size')
    with file.open('rb') as src, dest.open('xb') as dst:
        remaining = size
        while remaining:
            chunk = src.read(min(remaining, 1024**2))
            if not chunk:
                raise ValueError('Assessment input shrank while staging')
            dst.write(chunk)
            remaining -= len(chunk)
        if src.read(1):
            raise ValueError('Assessment input grew while staging')
    digest = sha256(dest)
    if large_image_sha256 is not None and digest != large_image_sha256:
        raise ValueError('Large image digest mismatch')
    return digest


def scan(snapshot, files, output, context, expected_type, sandbox_binary=None, large_image_sha256=None):
    # Check isolation BEFORE touching/copying large databases or inputs.
    bwrap = str(regular(sandbox_binary)) if sandbox_binary else shutil.which('bwrap')
    if not bwrap:
        raise RuntimeError('bubblewrap unavailable; refusing an unsandboxed scan')
    if sha256(regular(bwrap)) != read_json(POLICY)['sandbox']['binarySha256']:
        raise ValueError('Sandbox binary differs from reviewed package; refusing execution')
    receipt = verify_snapshot(snapshot)
    freshness = read_json(POLICY)['advisories']['freshnessHours']
    age = (datetime.now(timezone.utc) - datetime.fromisoformat(receipt['sourceUpdatedAt'].replace('Z', '+00:00'))).total_seconds() / 3600
    if age < 0 or (context == 'refreshed' and age > freshness):
        raise ValueError('Refreshed assessment needs deliberately refreshed, sufficiently recent data')
    with tempfile.TemporaryDirectory(prefix='utilibre-assessment-input-') as directory:
        source = Path(directory)
        identities = []
        for file in files:
            file = regular(file)
            if (expected_type == 'image' and (len(files) != 1 or file.suffix != '.tar')) or (
                    expected_type != 'image' and file.name not in MANIFESTS):
                raise ValueError('Unsupported input; use a recognized code manifest or saved image tar')
            dest = source / ('artifact.tar' if expected_type == 'image' else file.name)
            if dest.exists():
                raise ValueError('Duplicate input filename')
            digest = stage_input(file, dest, expected_type, large_image_sha256)
            identities.append({'name': dest.name, 'sha256': digest})
        if not identities:
            raise ValueError('No assessment inputs')
        # Trivy materializes individual image files, including Node executables
        # larger than the normal command limit. Keep the 8 MiB report and
        # stream limits and expose only a new disposable scratch directory.
        with tempfile.TemporaryDirectory(prefix='utilibre-trivy-') as scratch:
            args = sandbox_command(bwrap, snapshot, source, output, expected_type, scratch)
            opts = {'file_limit': 256 * 1024**2} if expected_type == 'image' else {}
            result = run(args, cwd=source, timeout=100, accepted=tuple(range(256)),
                         large_image_scan=large_image_sha256 is not None, **opts)
        write_private(output / 'scanner.log', result.stderr.decode(errors='replace'))
        if result.returncode:
            raise RuntimeError('Scanner/sandbox failed; private scanner.log retained')
        normalized = normalize(read_json(output / 'raw.json'), expected_type)
        verify_snapshot(snapshot)
        normalized.update(context=context, snapshotSha256=sha256(snapshot / 'snapshot.json'),
            completedAt=datetime.now(timezone.utc).isoformat(), sourceUpdatedAt=receipt['sourceUpdatedAt'],
            adapterSha256=sha256(Path(__file__)), scannerArguments=args[args.index('--chdir') + 2:],
            inputs=sorted(identities, key=lambda r:r['name']), policySha256=sha256(POLICY),
            engine=receipt['engine'], sandboxSha256=sha256(bwrap), advisoryAgeHours=age,
            freshnessHours=freshness, expectedType=expected_type, rawSha256=sha256(output / 'raw.json'),
            securityClearance=False, releaseApproval=False)
        return normalized


def compare(before, after):
    for key in ('snapshotSha256', 'policySha256', 'engine', 'expectedType', 'scannerArguments'):
        if not before.get(key) or before[key] != after.get(key):
            raise ValueError('Comparison needs identical engine, rules/policy, advisory snapshot and scope')
    for report in (before, after):
        if report.get('status') not in ('findings-need-review', 'no-findings-in-declared-scope'):
            raise ValueError('Failed/incomplete assessments cannot establish a finding change')
    old = Counter(canonical(f) for f in before['findings'])
    new = Counter(canonical(f) for f in after['findings'])
    return {'newlyDetected': [json.loads(f) for f in sorted((new-old).elements())],
            'noLongerDetected': [json.loads(f) for f in sorted((old-new).elements())],
            'unchangedOccurrences': sum((old & new).values()), 'releaseApproval': False,
            'note': 'Detection changes are not proof of remediation or exploitability; behavior gates remain required.'}


def inspect_assessment(path):
    """Read existing evidence for a repair report; never start/refresh a scan."""
    path = regular(path)
    report = read_json(path)
    raw = path.parent / 'raw.json'
    if report.get('rawSha256') != sha256(regular(raw)):
        raise ValueError('Raw evidence identity mismatch')
    normalized = normalize(read_json(raw), report['expectedType'])
    if any(report.get(k) != value for k, value in normalized.items()):
        raise ValueError('Normalized report differs from retained raw evidence')
    policy = read_json(POLICY)
    if report.get('engine') != policy['engine'] or report.get('policySha256') != sha256(POLICY):
        raise ValueError('Assessment engine/policy differs from review')
    if not report.get('inputs') or not report.get('snapshotSha256'):
        raise ValueError('Assessment lacks input/advisory identity')
    freshness = 'unverified'
    if report.get('completedAt') and report.get('sourceUpdatedAt'):
        now = datetime.now(timezone.utc)
        ages = [(now - datetime.fromisoformat(report[key].replace('Z', '+00:00'))).total_seconds() / 3600
                for key in ('completedAt', 'sourceUpdatedAt')]
        freshness = 'fresh' if all(0 <= age <= policy['advisories']['freshnessHours'] for age in ages) else 'stale'
    return {'path': str(path), 'reportSha256': sha256(path), 'status': report['status'],
        'packages': report['packages'], 'findingOccurrences': len(report['findings']),
        'severities': dict(sorted(Counter(f['Severity'] for f in report['findings']).items())),
        'inputs': report['inputs'], 'expectedType': report['expectedType'],
        'snapshotSha256': report['snapshotSha256'], 'freshness': freshness,
        'completedAt': report.get('completedAt'), 'sourceUpdatedAt': report.get('sourceUpdatedAt'),
        'context': report.get('context'), 'scope': 'declared immutable input; not proof of deployed identity or full coverage',
        'securityClearance': False, 'releaseApproval': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='operation', required=True)
    cap = sub.add_parser('capture')
    cap.add_argument('--cache', required=True, type=Path)
    cap.add_argument('--binary', required=True, type=Path)
    cap.add_argument('--output', required=True)
    check = sub.add_parser('scan')
    check.add_argument('--snapshot', required=True, type=Path)
    check.add_argument('--input', action='append', required=True, type=Path)
    check.add_argument('--context', choices=['archived', 'refreshed'], required=True)
    check.add_argument('--expected-type', required=True,
        choices=['npm', 'pnpm', 'yarn', 'cargo', 'composer', 'pip', 'poetry', 'uv', 'gomod', 'image'])
    check.add_argument('--output', required=True)
    check.add_argument('--large-image-sha256', help='Pin a saved image over 1 GiB, maximum 1536 MiB')
    check.add_argument('--sandbox-binary', type=Path, help='Pinned bwrap extracted outside the host package database')
    diff = sub.add_parser('compare')
    diff.add_argument('--before', required=True, type=Path)
    diff.add_argument('--after', required=True, type=Path)
    diff.add_argument('--output', required=True)
    args = parser.parse_args()
    output = private_output(args.output)
    try:
        if args.operation == 'capture':
            result = capture(args.cache, args.binary, output)
        elif args.operation == 'scan':
            result = scan(args.snapshot.absolute(), args.input, output, args.context, args.expected_type,
                          args.sandbox_binary, args.large_image_sha256)
        else:
            reports = []
            for path in (args.before, args.after):
                report = read_json(path)
                raw = path.parent / 'raw.json'
                if report.get('rawSha256') != sha256(regular(raw)):
                    raise ValueError('Raw evidence identity mismatch')
                current = normalize(read_json(raw), report['expectedType'])
                if any(report.get(k) != v for k, v in current.items()):
                    raise ValueError('Normalized report differs from retained raw evidence')
                reports.append(report)
            result = compare(*reports)
            result['status'] = 'compared-not-approved'
        write_private(output / 'assessment.json', json.dumps(result, indent=2, sort_keys=True) + '\n')
        print(json.dumps({'output': str(output), 'status': result.get('status', 'snapshot-captured'), 'releaseApproval': False}))
        if result.get('findings'):
            raise SystemExit(2)
    except (OSError, ValueError, RuntimeError, KeyError, TypeError, AttributeError) as error:
        if hasattr(error, 'stderr'):
            write_private(output / 'failure.log', str(error) + '\n' +
                          error.stdout.decode(errors='replace') + error.stderr.decode(errors='replace'))
        write_private(output / 'assessment.json', json.dumps({'status': 'failed', 'reason': str(error),
            'securityClearance': False, 'releaseApproval': False}, indent=2) + '\n')
        print(json.dumps({'output': str(output), 'status': 'failed', 'reason': str(error)}))
        raise SystemExit(1)


if __name__ == '__main__':
    main()
