"""Assess one immutable candidate against the frozen full-fleet baseline.

All severities and raw findings are retained. A passing comparison is evidence,
not a claim that the candidate has no vulnerabilities.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from datetime import datetime, timezone

os.umask(0o077)
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
baseline = json.loads((ROOT / 'before-security.json').read_text())
cache = ROOT / 'scan-cache'
if not cache.exists():
    cache.mkdir()
    for name in ('db', 'java-db'):
        shutil.copytree(Path('/var/cache/utilibre-security') / name, cache / name)
    metadata = json.loads((cache / 'db/metadata.json').read_text())
    assert metadata['UpdatedAt'] == baseline['database']['updatedAt']
    receipt = {'databaseSha256': sha(cache / 'db/trivy.db'), 'metadata': metadata,
               'scannerSha256': sha('/opt/utilibre/maintenance/bin/trivy'),
               'javaDatabase': {p.name: sha(p) for p in (cache / 'java-db').iterdir() if p.is_file()}}
    (ROOT / 'scanner-inputs.json').write_text(json.dumps(receipt, indent=2)+'\n')
pins = json.loads((ROOT / 'scanner-inputs.json').read_text())
assert sha(cache / 'db/trivy.db') == pins['databaseSha256']
assert sha('/opt/utilibre/maintenance/bin/trivy') == pins['scannerSha256']
for name, digest in pins['javaDatabase'].items():
    assert sha(cache / 'java-db' / name) == digest

out = (ROOT / sys.argv[1]).resolve()
assert out.is_relative_to(ROOT) and out != ROOT
build = json.loads((out / 'build.json').read_text())
assert build['passed']
raw = out / 'after-scan.json'
if not raw.exists():
    args = ['unshare', '--net', '--', '/opt/utilibre/maintenance/bin/trivy', 'image',
            '--config', '/dev/null', '--ignorefile', '/dev/null', '--skip-check-update',
            '--skip-version-check', '--skip-vex-repo-update', '--disable-telemetry',
            '--cache-dir', str(cache), '--cache-backend', 'memory', '--scanners', 'vuln',
            '--offline-scan', '--skip-db-update', '--skip-java-db-update', '--parallel', '1',
            '--timeout', '5m', '--no-progress', '--list-all-pkgs', '--image-src', 'docker',
            '--format', 'json', '--output', str(raw), build['imageId']]
    with (out / 'scanner.log').open('wb') as log:
        subprocess.run(args, stdout=log, stderr=log, timeout=330, check=True,
                       env={**os.environ, 'GOMAXPROCS': '1', 'GOMEMLIMIT': '1GiB',
                            'TRIVY_DISABLE_TELEMETRY': 'true'})
scan = json.loads(raw.read_text())
assert scan['Metadata']['ImageID'] == build['imageId']
before = next(x['findings'] for x in baseline['images'] if x['id'] == build['base'])
after = [{'id': v['VulnerabilityID'], 'package': v['PkgName'],
          'installed': v['InstalledVersion'], 'severity': v['Severity'],
          'type': r['Type'], 'target': r['Target']}
         for r in scan['Results'] for v in r.get('Vulnerabilities', [])]
selected = set(build['packages'])

def identity(f):
    os_package = f['type'] in ('debian', 'alpine', 'ubuntu')
    return (f['id'], f['package'], None if os_package and f['package'] in selected else f['installed'],
            f['severity'], f['type'] if os_package else f['target'])

old_ids = {identity(f) for f in before}
added = [f for f in after if identity(f) not in old_ids]
assert not added, 'New findings require explicit investigation'
target = lambda fs: [f for f in fs if f['type'] in ('debian', 'alpine', 'ubuntu') and f['package'] in selected]
receipt = {'passed': True, 'date': datetime.now(timezone.utc).isoformat(),
           'base': build['base'], 'imageId': build['imageId'],
           'targetedBefore': len(target(before)), 'targetedAfter': len(target(after)),
           'remainingTargetedFindings': target(after), 'newFindings': added,
           'remaining': {s: sum(f['severity'] == s for f in after)
                         for s in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')},
           'databaseSha256': pins['databaseSha256'], 'scannerSha256': pins['scannerSha256'],
           'advisoryUpdatedAt': pins['metadata']['UpdatedAt'], 'rawScanSha256': sha(raw),
           'network': 'none', 'deploymentApproved': False}
assert not (out / 'scan-gate.json').exists(), 'Preserve completed evidence'
(out / 'scan-gate.json').write_text(json.dumps(receipt, indent=2)+'\n')
print(json.dumps({k: receipt[k] for k in ('targetedBefore', 'targetedAfter', 'remaining')}))
