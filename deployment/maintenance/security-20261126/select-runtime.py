"""Pin the current normal/FIPS fleet to completed native builds and vendor Zstd."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import re

os.umask(0o077)
HERE = Path(__file__).resolve().parent
OLD = HERE.parent/'security-20261122'
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
assert sys.argv[1:] in (['normal'],['fips'],['dhi'])
variant = sys.argv[1]
work = ROOT/('runtime-'+variant)
work.mkdir(exist_ok=True)
manifest = HERE/('runtime-'+variant+'-inputs.json')
assert not manifest.exists()
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
read = lambda p: json.loads(Path(p).read_text())
builddir = ROOT/('openssl-'+variant)/'openssl-build'
built = read(builddir/'built.json')
assert built['passed'] and built['network']=='none'
assert 'Files=347, Tests=4932,' in (builddir/'build.log').read_text()
queue = read(ROOT/'before-security-queue.json')
baseline = read(ROOT/'before-security.json')
old_version = '3.5.9-1~deb13u1+utilibre1'+('akfips1' if variant=='fips' else '')
selected = {r['artifact'] for r in queue['items'] if r['id']=='CVE-2026-107494'
            and (r['installed']==old_version if variant!='dhi' else '+dhi' in r['installed']) and r['scope']=='runtime-image'}
# Accept only the explicitly retained Debian runtime roles. Distroless is a
# separate packaging path and must not acquire a shell/package manager.
oldrows = [r for filename in ('openssl-runtime-inputs.json','openssl-extra-runtime-inputs.json',
    'openssl-relay-runtime-inputs.json','openssl-penpot-runtime-inputs.json','openssl-fips-runtime-inputs.json','dhi-successor-inputs.json')
    for r in read(OLD/filename)['rows']]
acquisition = work/'debian-acquisition'
acquisition.mkdir()
packages = {}
for name in ('libssl3t64','openssl','openssl-provider-legacy','libssl-dev'):
    file = builddir/(name+'_'+built['candidateVersion']+'_amd64.deb')
    assert sha(file)==built['artifacts'][file.name]
    fields = {field:subprocess.check_output(['dpkg-deb','-f',str(file),field],text=True).strip()
              for field in ('Package','Version','Depends','Pre-Depends')}
    assert fields['Package']==name and fields['Version']==built['candidateVersion']
    packages[name]={'name':name,'version':fields['Version'],'file':file.name,'sha256':sha(file),
        'depends':fields['Depends'],'preDepends':fields['Pre-Depends'],'distribution':'trixie',
        'origin':'Authenticated Debian source, previous repairs, upstream QUIC retransmission correction'}
    os.link(file,acquisition/file.name)
for name,pin in read(ROOT/'debian-acquisition/authenticated.json')['packages'].items():
    name=pin['name']; packages[name]=pin
    os.link(ROOT/'debian-acquisition'/pin['file'],acquisition/pin['file'])
sys.path.insert(0,str(OLD))
from assessment_helpers import installed_packages
inventory=work/'dpkg-image-inventory'; inventory.mkdir()
rows=[]
for image in baseline['images']:
    if image['id'] not in selected: continue
    if image['containers']==['utilibre-community-yopass-1']: continue
    if image['containers']==['utilibre-expanded-penpot-admin-console-1']: continue
    candidates=[r for r in oldrows if set(r['containers'])==set(image['containers'])]
    assert candidates, image['containers']
    prior=candidates[-1]; key=prior['key']
    status=subprocess.check_output(['docker','run','--rm','--network','none','--read-only',
        '--cap-drop','ALL','--security-opt','no-new-privileges','--memory','128m','--cpus','.5',
        '--pids-limit','32','--entrypoint','cat',image['id'],'/var/lib/dpkg/status'],timeout=30)
    installed=installed_packages(status)
    (inventory/(image['id'][7:]+'.json')).write_text(json.dumps({'image':image['id'],
        'packages':installed,'complete':True,'statusSha256':hashlib.sha256(status).hexdigest(),'network':'none'},indent=2)+'\n')
    wanted={n:{'installed':p['installed'],'package':n} for n,p in installed.items() if n in packages
            and (variant!='dhi' or n in ('libssl3t64','openssl','openssl-provider-legacy','libssl-dev'))}
    assert wanted['libssl3t64']['installed']==('3.5.9-1~deb13u1+dhi0' if variant=='dhi' else old_version)
    if variant!='dhi':assert wanted['libzstd1']['installed']=='1.5.7+dfsg-1'
    row={'key':key,'base':image['id'],'containers':image['containers'],'kind':'debian','suite':'trixie',
         'packages':wanted,'candidate':'utilibre-security-'+key+':20261126',
         'approval':'preparation-only','releaseApproval':'not-approved'}
    if 'consumerProfile' in prior:row['consumerProfile']=prior['consumerProfile']
    if key.startswith('services-'):
        service=key.removeprefix('services-')
        text=(HERE.parents[2]/'deployment/utilibre/compose.yaml').read_text()
        match=re.search(r'^  '+re.escape(service)+r':\n(?:(?:    .*|)\n)*?    image: (\S+)$',text,re.M)
        assert match, service
        row['sourceMirrorPreviousRef']=match[1]
    rows.append(row)
assert len(rows)=={'fips':1,'normal':18,'dhi':2}[variant], len(rows)
fixtures=work/'fixtures'; fixtures.mkdir(); fixtures.chmod(0o755)
oldfixture=read(OLD/'openssl-runtime-inputs.json')['nativeFixture']
cli=ROOT.parent/'security-20261122/openssl-runtime/fixtures/openssl'
assert sha(cli)==oldfixture['cliSha256']; shutil.copyfile(cli,fixtures/'openssl'); (fixtures/'openssl').chmod(0o755)
manifest.write_text(json.dumps({'schemaVersion':1,'minimumFreeBytes':8*1024**3,
    'database':read(ROOT/'scanner-inputs.json'),'exporterSha256':sha(OLD.parent/'security-20261109/zlib-check.py'),
    'sourceBuildSha256':sha(builddir/'built.json'),'sourceBuildDirectory':str(builddir),
    'nativeFixture':oldfixture,'packages':packages,'rows':rows},indent=2)+'\n')
print(variant+': '+str(len(rows))+' exact runtime images selected')
