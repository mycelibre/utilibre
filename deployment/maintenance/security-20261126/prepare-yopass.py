"""Apply two exact library payloads to Yopass without adding runtime tools."""
import datetime
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import tarfile

os.umask(0o077)
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'security-20261122'
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
work=ROOT/'runtime-distroless';out=work/'vendor-debian/community-yopass';out.mkdir(parents=True,exist_ok=True)
assert not (out/'build.json').exists()
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
run=lambda a,**k:subprocess.check_output(a,stderr=subprocess.PIPE,timeout=240,**k)
docker=lambda *a:run(['docker',*a]).decode().strip()
source=read(HERE/'runtime-normal-inputs.json')
image=next(i for i in read(ROOT/'before-security.json')['images'] if i['containers']==['utilibre-community-yopass-1'])
row={'key':'community-yopass','base':image['id'],'containers':image['containers'],'kind':'debian','suite':'trixie',
     'candidate':'utilibre-security-community-yopass:20261126','releaseApproval':'not-approved','approval':'preparation-only',
     'packages':{'libssl3t64':{'installed':'3.5.9-1~deb13u1+utilibre1','package':'libssl3t64'},
                 'libzstd1':{'installed':'1.5.7+dfsg-1','package':'libzstd1'}}}
assert docker('inspect','--format','{{.Image}}',row['containers'][0])==row['base']
inputs={**source,'rows':[row],'packages':{n:source['packages'][n] for n in row['packages']}}
(HERE/'runtime-distroless-inputs.json').write_text(json.dumps(inputs,indent=2)+'\n')
for name in ('fixtures','debian-acquisition','dpkg-image-inventory'):(work/name).mkdir(exist_ok=True)
shutil.copyfile(ROOT/'runtime-normal/fixtures/openssl',work/'fixtures/openssl');(work/'fixtures/openssl').chmod(0o755)
helper_path=OLD.parent/'security-20261109/zlib-check.py'
assert sha(helper_path)==inputs['exporterSha256']
spec=importlib.util.spec_from_file_location('scope_helper',helper_path);helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper)
before=helper.export_manifest(row['base'])
assert not any(p in before for p in ('bin/sh','usr/bin/dpkg','etc/ld.so.cache'))
context=out/'context';context.mkdir();overlay=context/'overlay';overlay.mkdir()
for name,p in row['packages'].items():
    pin=inputs['packages'][name];deb=ROOT/'runtime-normal/debian-acquisition'/pin['file'];assert sha(deb)==pin['sha256']
    os.link(deb,work/'debian-acquisition'/pin['file'])
    cid=docker('create','--entrypoint','/unused',row['base'])
    try:
        packed=run(['docker','cp',cid+':/var/lib/dpkg/status.d/'+name,'-'])
        with tarfile.open(fileobj=io.BytesIO(packed)) as tar:
            members=list(tar);assert len(members)==1 and members[0].isfile()
            old=tar.extractfile(members[0]).read().decode()
    finally:docker('rm','-v',cid)
    assert 'Package: '+name+'\n' in old and '\nVersion: '+p['installed']+'\n' in old
    run(['dpkg-deb','-x',str(deb),str(overlay)])
    control=out/('control-'+name);run(['dpkg-deb','-e',str(deb),str(control)])
    assert not any((control/n).exists() for n in ('preinst','postinst','prerm','postrm'))
    status=overlay/'var/lib/dpkg/status.d';status.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(control/'control',status/name);shutil.copyfile(control/'md5sums',status/(name+'.md5sums'))
    run(['md5sum','--check',str(status/(name+'.md5sums'))],cwd=overlay)
allowed={str(p.relative_to(overlay)) for p in overlay.rglob('*')}
(context/'Dockerfile').write_text('FROM '+row['base']+'\nCOPY overlay/ /\n')
with (out/'build.log').open('wb') as log:
    subprocess.run(['docker','build','--network','none','--pull=false','-t',row['candidate'],str(context)],
        check=True,stdout=log,stderr=log,timeout=240,env={**os.environ,'DOCKER_BUILDKIT':'0'})
candidate=docker('image','inspect','--format','{{.Id}}',row['candidate'])
assert json.loads(docker('image','inspect','--format','{{json .Config}}',candidate))==json.loads(docker('image','inspect','--format','{{json .Config}}',row['base']))
after=helper.export_manifest(candidate)
changed={p:{'before':before.get(p),'after':after.get(p)} for p in before.keys()|after.keys() if before.get(p)!=after.get(p)}
assert set(changed)<=allowed, set(changed)-allowed
assert all(v==after.get(p) for p,v in before.items() if p.startswith('etc/'))
assert not any(p in after for p in ('bin/sh','usr/bin/dpkg','etc/ld.so.cache'))
limits=['--rm','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
        '--user','65534:65534','--memory','128m','--cpus','.5','--pids-limit','32','--log-driver','none']
abi={};native=[]
for im in (row['base'],candidate):
    prefix=['docker','run',*limits,'-v',str(work/'fixtures/openssl')+':/native:ro','--entrypoint','/native',im]
    version=run(prefix+['version'])
    # The retained CLI is 3.5.7; its loaded library must report 3.5.9.
    assert version.startswith(b'OpenSSL 3.5.') and b'Library: OpenSSL 3.5.9' in version
    assert run(prefix[:3]+['-i']+prefix[3:]+['dgst','-sha256'],input=b'fictional crypto fixture').decode().strip().endswith(hashlib.sha256(b'fictional crypto fixture').hexdigest())
    assert len(run(prefix+['rand','-hex','16']).strip())==32
    assert b'default' in run(prefix+['list','-providers'])
    assert run(['docker','run',*limits,'-v',str(ROOT/'fixtures/zstd-native')+':/native:ro','--entrypoint','/native',im]).decode().strip()=='ZSTD_NATIVE_PASSED roundtrip-stream-reuse-dictionary-truncated-invalid-empty'
    for name in ('libssl.so.3','libcrypto.so.3','libzstd.so.1'):
        cid=docker('create',im)
        try:
            path=out/(im[7:19]+'-'+name);run(['docker','cp','-L',cid+':/usr/lib/x86_64-linux-gnu/'+name,str(path)])
        finally:docker('rm','-v',cid)
        symbols={a[7] for line in run(['readelf','--dyn-syms','--wide',str(path)]).decode().splitlines()
                 if len(a:=line.split())>=8 and a[4] in ('GLOBAL','WEAK') and a[6]!='UND'}
        needed=[l[l.index('('):] for l in run(['readelf','-d',str(path)]).decode().splitlines() if '(NEEDED)' in l or '(SONAME)' in l]
        assert len(symbols)>50
        if name in abi:assert set(abi[name]['symbols'])<=symbols and abi[name]['needed']==needed
        abi[name]={'symbols':sorted(symbols),'needed':needed,'sha256':sha(path)}
    native.append({'imageId':im,'passed':True,'checks':11})
common={'passed':True,'date':datetime.datetime.now(datetime.timezone.utc).isoformat(),'base':row['base'],'imageId':candidate}
(out/'changes.json').write_text(json.dumps(changed,indent=2)+'\n')
(out/'build.json').write_text(json.dumps({**row,**common,'configurationUnchanged':True,'unrelatedPackagesUnchanged':True,
    'changedFiles':sorted(changed),'nativeRows':native,'deployed':False},indent=2)+'\n')
(out/'consumer.json').write_text(json.dumps({**common,'nativeRows':native,'abiPreserved':True,'abi':abi,'network':'none'},indent=2)+'\n')
(out/'full-scope.json').write_text(json.dumps({**common,'allUnrelatedImageFilesUnchanged':True,'unrelatedDpkgRecordsUnchanged':True,
    'configurationUnchanged':True,'changesSha256':sha(out/'changes.json'),'noShellOrPackageManagerAdded':True},indent=2)+'\n')
print('Yopass: two library payloads, complete image scope, three ABIs and 11 native checks pass')
