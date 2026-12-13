"""Refresh existing native sandbox/source reviews without overwriting history."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/grist')
ROOT.mkdir(exist_ok=True)
node='/root/.nvm/versions/node/v24.22.3/bin/node'
recipes=[]
for relative in ['sandbox-inventory/check-runtime.mjs','sandbox-inventory/review.mjs','security-20261103/review-deno-zip.mjs']:
    original=HERE.parent/relative;code=original.read_text()
    code=re.sub(r"from (['\"])(\.[^'\"]+)\1",lambda m:'from '+json.dumps((original.parent/m[2]).resolve().as_uri()),code)
    code=code.replace('/var/lib/utilibre-maintenance/sandbox-inventory-20261012','/var/lib/utilibre-maintenance/security-20261126/grist')
    code=code.replace('sandbox-inventory-20261012/runtime-permissions.json','security-20261126/grist/runtime-permissions.json')
    if original.name=='review.mjs':
        code=code.replace("root+'/'+reviewFile",json.dumps(str(ROOT/'dns-review.json')))
    if original.name=='review-deno-zip.mjs':
        code=code.replace("new URL('./deno-zip-inputs.json',import.meta.url)",json.dumps(str(original.with_name('deno-zip-inputs.json'))))
        code=code.replace("dir+'/deno-zip-review.json'",json.dumps(str(ROOT/'zip-review.json')))
    out=ROOT/original.name;assert not out.exists();out.write_text(code)
    recipes.append({'original':str(original),'originalSha256':hashlib.sha256(original.read_bytes()).hexdigest(),
        'adapterSha256':hashlib.sha256(code.encode()).hexdigest()})
    with (ROOT/(original.name+'.log')).open('wb') as log:
        subprocess.run([node,str(out)],check=True,stdout=log,stderr=log,timeout=240)
dns=json.loads((ROOT/'dns-review.json').read_text());zipreview=json.loads((ROOT/'zip-review.json').read_text())
assert dns['scanDate']==zipreview['scanDate']
decisions=dns['decisions']+zipreview['decisions'];assert len(decisions)==4
(ROOT/'review.json').write_text(json.dumps({'schemaVersion':1,'scanDate':dns['scanDate'],'decisions':decisions,'recipes':recipes},indent=2)+'\n')
print('Four exact source-lock reviews refreshed against the current Grist native sandbox and configuration')
