"""Run the existing exact Compose activation and rollback gates for 4get."""
import hashlib
import json
import os
from pathlib import Path
import sys

os.umask(0o077)
HERE = Path(__file__).resolve().parent
OLD = HERE.parent / 'security-20261122'
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
manifest = HERE / 'fontenc-release-inputs.json'
if not manifest.exists():
    inputs = json.loads((HERE / 'fontenc-inputs.json').read_text())
    inputs['database'] = json.loads((ROOT / 'scanner-inputs.json').read_text())
    row = inputs['rows'][0]
    out = ROOT / 'fontenc/fourget'
    build, scope, app, scan = [json.loads((out / (n+'.json')).read_text())
                               for n in ('build', 'scope', 'application', 'scan-gate')]
    assert all(x['passed'] for x in (build, scope, app, scan))
    assert all(x['imageId'] == build['imageId'] for x in (scope, app, scan))
    assert scope['allUnrelatedImageFilesUnchanged'] and scan['targetedAfter'] == 0
    assert scope['muslUnchanged'] and scope['unrelatedApkRecordsUnchanged']
    row['kind'] = 'alpine'
    row['releaseApproval'] = 'approved'
    row['reviewedEvidence'] = {n: sha(out/n) for n in
                              ('build.json', 'scope.json', 'application.json', 'scan-gate.json', 'after-scan.json')}
    manifest.write_text(json.dumps(inputs, indent=2)+'\n')
sys.path.insert(0, str(OLD))
from adapter_scope import relocate_directory
code = relocate_directory((OLD / 'release-nginx.py').read_text(), OLD)
code = code.replace("ROOT=Path('/var/lib/utilibre-maintenance/security-20261122')", 'ROOT=Path('+repr(str(ROOT))+')')
code = code.replace("HERE/'nginx-inputs.json'", 'Path('+repr(str(manifest))+')')
code = code.replace("ROOT/'nginx'", "ROOT/'fontenc'")
code = code.replace("ROOT/'release-nginx-adapter-v3.mjs'", "ROOT/'release-fontenc-adapter.mjs'")
adapter = ROOT / 'release-fontenc-adapter.py'
adapter.write_text(code)
sys.argv = [str(adapter), sys.argv[1], 'fourget']
exec(compile(code, str(adapter), 'exec'), {'__file__': str(adapter), '__name__': '__main__'})
