"""Reuse the existing host preflight and explicit console/backup window gate."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'security-20261122'
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
original=OLD/'release-host-openssl.mjs'
code=original.read_text()
changes=[("from '../security-20261103/release-lock.mjs'",'from '+json.dumps((OLD.parent/'security-20261103/release-lock.mjs').as_uri())),
    ('const here=path.dirname(fileURLToPath(import.meta.url));','const here='+json.dumps(str(OLD))+';'),
    ("const root='/var/lib/utilibre-maintenance/security-20261122'",'const root='+json.dumps(str(ROOT))),
    ("const old='3.5.7-1~deb13u3',next='3.5.9-1~deb13u1+utilibre1';","const old='3.5.9-1~deb13u1+utilibre1',next='3.5.9-1~deb13u1+utilibre2';"),
    ("read(here+'/openssl-runtime-inputs.json')",'read('+json.dumps(str(HERE/'host-openssl-inputs.json'))+')'),
    ("root+'/openssl-build-v2/built.json'",'root+\'/openssl-normal/openssl-build/built.json\'')]
for old,new in changes:
    assert code.count(old)==1,old
    code=code.replace(old,new)
adapter=ROOT/'host-openssl/release.mjs'
if adapter.exists():assert adapter.read_text()==code
else:adapter.write_text(code)
(ROOT/'host-openssl/release-recipe.json').write_text(json.dumps({'originalSha256':hashlib.sha256(original.read_bytes()).hexdigest(),
    'adapterSha256':hashlib.sha256(code.encode()).hexdigest(),'consoleBackupWindowGateRetained':True},indent=2)+'\n')
subprocess.run(['/root/.nvm/versions/node/v24.22.3/bin/node',str(adapter),*sys.argv[1:]],check=True)
