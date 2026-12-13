"""Native admin-console HTTP/authentication regression using disposable state."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import subprocess

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/runtime-admin')
out=ROOT/'vendor-debian/expanded-penpot-admin-console'
b=json.loads((out/'build.json').read_text());assert b['passed']
assert not (out/'application.json').exists()
original=HERE.parent/'tanstack-20261021/check.mjs'
code=original.read_text()
def replace(a,v):
    global code
    assert code.count(a)==1,a
    code=code.replace(a,v)
replace("import {base,candidate,target,sha,backport} from './backport.mjs';",
        'const base='+json.dumps(b['base'])+',candidate='+json.dumps(b['candidate'])+',target="/nitrate/apps/admin-console/.output/server/_ssr/ssr.mjs";')
replace("const dir='/var/lib/utilibre-maintenance/tanstack-20261021'",'const dir='+json.dumps(str(out)))
replace("assert(rows[0].observations.every(r=>r.htmlInjected),'Must reproduce actual GET/POST forged HTML, not count unrelated failure');",
        "assert(rows[0].observations.every(r=>!r.markerPresent && r.status===401),'Prior authentication repair must remain effective');")
replace('baselineReproduced:true','baselineRepairPreserved:true')
replace("console.log('Native forged-response baseline reproduced; patched GET/POST reject injection and normal server functions pass')",
        "console.log('Both admin images reject forged responses and preserve legitimate server functions')")
adapter=out/'check-admin.mjs';adapter.write_text(code)
with (out/'native-admin.log').open('wb') as log:
    subprocess.run(['/root/.nvm/versions/node/v24.22.3/bin/node',str(adapter)],check=True,stdout=log,stderr=log,timeout=300)
native=json.loads((out/'native.json').read_text());assert native['passed'] and native['imageId']==b['imageId']
(out/'application.json').write_text(json.dumps({'passed':True,'date':datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'base':b['base'],'imageId':b['imageId'],'native':native,'productionChanged':False,
    'fixtureSha256':hashlib.sha256(original.read_bytes()).hexdigest(),'adapterSha256':hashlib.sha256(adapter.read_bytes()).hexdigest()},indent=2)+'\n')
print('Admin console: native migration, HTTP, server functions and authentication checks passed')
