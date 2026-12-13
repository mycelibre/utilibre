"""Compare the stable SONAME even when the versioned filename changes."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

os.umask(0o077)
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/runtime-bookworm')
out=ROOT/'vendor-debian'/sys.argv[1]
b=json.loads((out/'build.json').read_text());assert b['passed']
assert not (out/'zstd-abi.json').exists()
rows=[]
for image in (b['base'],b['imageId']):
    cid=subprocess.check_output(['docker','create','--network','none',image],text=True).strip()
    path=out/(image[7:19]+'-libzstd.so.1')
    try:subprocess.run(['docker','cp','-L',cid+':/usr/lib/x86_64-linux-gnu/libzstd.so.1',str(path)],check=True,capture_output=True)
    finally:subprocess.run(['docker','rm','-v',cid],check=True,capture_output=True)
    lines=subprocess.check_output(['readelf','--dyn-syms','--wide',str(path)],text=True).splitlines()
    symbols=sorted({a[7].replace('@@','@') for l in lines if len(a:=l.split())>=8 and a[4] in ('GLOBAL','WEAK') and a[6]!='UND'})
    dynamic=subprocess.check_output(['readelf','-d',str(path)],text=True).splitlines()
    needed=sorted(l[l.index('('):] for l in dynamic if '(NEEDED)' in l or '(SONAME)' in l)
    rows.append({'imageId':image,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'symbols':symbols,'dynamic':needed})
assert len(rows[0]['symbols'])>100 and set(rows[0]['symbols'])<=set(rows[1]['symbols'])
assert rows[0]['dynamic']==rows[1]['dynamic']
(out/'zstd-abi.json').write_text(json.dumps({'passed':True,'base':b['base'],'imageId':b['imageId'],
    'stableSoname':'libzstd.so.1','allPriorExportsPreserved':True,'loaderDependenciesUnchanged':True,
    'rows':rows,'productionChanged':False},indent=2)+'\n')
print(sys.argv[1]+': complete Zstandard SONAME ABI preserved')
