"""Prepare the four host packages and exact rollback without changing the host."""
import hashlib
import json
import os
from pathlib import Path
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'security-20261122'
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
mode=sys.argv[1]
assert mode in ('prepare','scan')
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
manifest=HERE/'host-openssl-inputs.json'
if not manifest.exists():
    inputs=json.loads((HERE/'runtime-normal-inputs.json').read_text())
    inputs['packages']={n:p for n,p in inputs['packages'].items() if n in ('libssl3t64','openssl','openssl-provider-legacy','libssl-dev')}
    inputs['rows']=[]
    manifest.write_text(json.dumps(inputs,indent=2)+'\n')
out=ROOT/'host-openssl'
rollback=out/'rollback';rollback.mkdir(parents=True,exist_ok=True)
old_build=ROOT.parent/'security-20261122/openssl-build-v2'
old_proof=json.loads((old_build/'built.json').read_text())
assert old_proof['passed'] and old_proof['candidateVersion']=='3.5.9-1~deb13u1+utilibre1'
records=[]
for name in ('libssl3t64','openssl','openssl-provider-legacy','libssl-dev'):
    file=name+'_'+old_proof['candidateVersion']+'_amd64.deb'
    assert sha(old_build/file)==old_proof['artifacts'][file]
    if not (rollback/file).exists():os.link(old_build/file,rollback/file)
    records.append({'package':name,'file':file,'sha256':sha(rollback/file)})
(rollback/'authenticated.json').write_text(json.dumps({'packages':records,
    'sourceBuildSha256':sha(old_build/'built.json'),'origin':'Retained completed native build; installed payload is verified independently'},indent=2)+'\n')
sys.path.insert(0,str(OLD))
from adapter_scope import relocate_directory
original=OLD/('prepare-host-openssl.py' if mode=='prepare' else 'scan-host-openssl.py')
code=relocate_directory(original.read_text(),OLD)
code=code.replace("Path('/var/lib/utilibre-maintenance/security-20261122')",'Path('+repr(str(ROOT))+')')
code=code.replace("HERE / 'openssl-runtime-inputs.json'",'Path('+repr(str(manifest))+')')
code=code.replace("ROOT / 'openssl-build-v2'",'Path('+repr(str(ROOT/'openssl-normal/openssl-build'))+')')
if mode=='prepare':
    code=code.replace("old_version = '3.5.7-1~deb13u3'","old_version = '3.5.9-1~deb13u1+utilibre1'")
    code=code.replace("new_version = '3.5.9-1~deb13u1+utilibre1'","new_version = '3.5.9-1~deb13u1+utilibre2'")
else:
    # Keep the host environment intact; Trivy receives an explicit cache path.
    code=code.replace("'HOME': str(dest), ",'')
adapter=out/('run-'+mode+'.py')
if adapter.exists():assert adapter.read_text()==code
else:adapter.write_text(code)
exec(compile(code,str(adapter),'exec'),{'__file__':str(adapter),'__name__':'__main__'})
