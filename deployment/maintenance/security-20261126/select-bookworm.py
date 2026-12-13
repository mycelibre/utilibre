"""Pin eight existing Bookworm images to the completed native security rebuild."""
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
work=ROOT/'runtime-bookworm';work.mkdir(exist_ok=True)
manifest=HERE/'runtime-bookworm-inputs.json';assert not manifest.exists()
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
source=ROOT/'zstd-bookworm-build/results';built=read(source/'built.json');assert built['passed'] and built['network']=='none'
assert read(source/'source-scope.json')['runtimeSourceUnchanged']
queue=read(ROOT/'before-security-queue.json')
selected={r['artifact'] for r in queue['items'] if r['id']=='CVE-2026-124851' and r['installed']=='1.5.4+dfsg2-5' and r['status']=='needs-review'}
oldrows=read(OLD.parent/'security-20261109/zlib-bookworm-inputs.json')['rows']
acquisition=work/'debian-acquisition';acquisition.mkdir()
packages={}
for name in ('libzstd1','libzstd-dev','zstd'):
    file=source/(name+'_'+built['candidateVersion']+'_amd64.deb');assert sha(file)==built['artifacts'][file.name]
    fields={f:subprocess.check_output(['dpkg-deb','-f',str(file),f],text=True).strip() for f in ('Package','Version','Depends','Pre-Depends')}
    assert fields['Package']==name
    packages[name]={'name':name,'version':fields['Version'],'file':file.name,'sha256':sha(file),
        'depends':fields['Depends'],'preDepends':fields['Pre-Depends'],'distribution':'bookworm',
        'origin':'Authenticated Debian fixed source; Bookworm rebuild with packaging-only adjustments'}
    os.link(file,acquisition/file.name)
sys.path.insert(0,str(OLD));from assessment_helpers import installed_packages
inventory=work/'dpkg-image-inventory';inventory.mkdir();(work/'fixtures').mkdir()
rows=[]
for image in read(ROOT/'before-security.json')['images']:
    if image['id'] not in selected:continue
    prior=next(r for r in oldrows if set(r['containers'])==set(image['containers']))
    status=subprocess.check_output(['docker','run','--rm','--network','none','--read-only','--cap-drop','ALL',
        '--security-opt','no-new-privileges','--memory','128m','--cpus','.5','--pids-limit','32',
        '--entrypoint','cat',image['id'],'/var/lib/dpkg/status'],timeout=30)
    installed=installed_packages(status)
    (inventory/(image['id'][7:]+'.json')).write_text(json.dumps({'image':image['id'],'packages':installed,'complete':True,
        'statusSha256':hashlib.sha256(status).hexdigest(),'network':'none'},indent=2)+'\n')
    wanted={n:{'installed':p['installed'],'package':n} for n,p in installed.items() if n in packages}
    assert wanted['libzstd1']['installed']=='1.5.4+dfsg2-5'
    rows.append({'key':prior['key'],'base':image['id'],'containers':image['containers'],'kind':'debian',
        'suite':'bookworm','packages':wanted,'candidate':'utilibre-security-'+prior['key']+':20261126',
        'approval':'preparation-only','releaseApproval':'not-approved'})
assert len(rows)==8
manifest.write_text(json.dumps({'schemaVersion':1,'minimumFreeBytes':8*1024**3,'database':read(ROOT/'scanner-inputs.json'),
    'exporterSha256':sha(OLD.parent/'security-20261109/zlib-check.py'),'sourceBuildSha256':sha(source/'built.json'),
    'sourceBuildDirectory':str(source),'packages':packages,'rows':rows},indent=2)+'\n')
print('Eight Bookworm runtime candidates pinned')
