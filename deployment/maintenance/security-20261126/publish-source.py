"""Publish only source/build inputs through the existing corresponding-source mounts."""
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import tarfile

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
variant,mode,*revision=sys.argv[1:]
assert variant in ('normal','fips','dhi','zstd-bookworm') and mode in ('prepare','publish')
assert revision in ([],['v2']) and (not revision or variant=='zstd-bookworm')
build=ROOT/('zstd-bookworm-build/results' if variant=='zstd-bookworm' else 'openssl-'+variant+'/openssl-build')
proof=json.loads((build/'built.json').read_text())
assert proof['passed'] and proof['network']=='none' and not proof['deployed']
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
filename='security-'+('zstd-bookworm' if variant=='zstd-bookworm' else 'openssl-'+variant)+'-20261126-source'+('-v2' if revision else '')+'.tar.gz'
archive=ROOT/filename
receipt_file=ROOT/(variant+'-source-offer.json')
entries={}
for name,digest in proof['artifacts'].items():
    if name.endswith(('.dsc','.tar.xz','.tar.gz','.buildinfo')) or name=='build-packages.lock':
        assert sha(build/name)==digest
        entries['native/'+name]=(build/name,digest)
assert any(n.endswith('.dsc') for n in entries)
assert any('.orig.tar.' in n for n in entries)
assert any('.debian.tar.' in n for n in entries)
for name in (('acquire-zstd-source.py','prepare-zstd-bookworm.py','zstd-bookworm-inner.py','check-zstd-source-extra.py') if variant=='zstd-bookworm'
             else ('prepare-openssl.py','openssl-'+variant+'-inputs.json')):
    entries['integration/'+name]=(HERE/name,sha(HERE/name))
entries['integration/LICENSE']=(HERE.parents[2]/'LICENSE',sha(HERE.parents[2]/'LICENSE'))
text=('Corresponding source for '+proof['candidateVersion']+'.\n'
      'Extract native/*.dsc with dpkg-source -x. Install the build dependencies named in debian/control\n'
      'in an isolated Debian '+('Bookworm' if variant=='zstd-bookworm' else 'Trixie')+' build environment.\n'
      'Run dpkg-buildpackage -b -us -uc with native tests enabled; do not set nocheck.\n'
      'native/build-packages.lock and the .buildinfo record the completed build environment.\n'
      'All patches are included in the Debian source archive. No runtime configuration or data is included.\n'
      'See upstream and debian/copyright for licenses; integration is AGPL-3.0-or-later.\n')
manifest={'candidateVersion':proof['candidateVersion'],'sourceBuildSha256':sha(build/'built.json'),
          'files':{n:d for n,(_,d) in sorted(entries.items())}}
if mode=='prepare':
    assert not archive.exists() and not receipt_file.exists()
    with tarfile.open(archive,'w:gz',compresslevel=3) as tar:
        for name,(path,digest) in sorted(entries.items()):
            assert path.is_file() and not path.is_symlink() and path.stat().st_size<100*1024**2
            info=tar.gettarinfo(str(path),arcname=name);info.uid=info.gid=0;info.uname=info.gname='';info.mode=0o644
            with path.open('rb') as f:tar.addfile(info,f)
        for name,data in [('BUILD.txt',text.encode()),('SOURCE-MANIFEST.json',(json.dumps(manifest,indent=2)+'\n').encode())]:
            info=tarfile.TarInfo(name);info.size=len(data);info.mode=0o644;tar.addfile(info,io.BytesIO(data))
    with tarfile.open(archive) as tar:
        assert set(tar.getnames())==set(entries)|{'BUILD.txt','SOURCE-MANIFEST.json'}
        for name,(_,digest) in entries.items():assert hashlib.sha256(tar.extractfile(name).read()).hexdigest()==digest
    receipt={'passed':True,'published':False,'file':filename,'sha256':sha(archive),
             'sourceBuildSha256':manifest['sourceBuildSha256'],'manifest':manifest,
             'destinations':['/opt/utilibre/toolbox-public','/opt/utilibre/records/public']}
else:
    receipt=json.loads(receipt_file.read_text());assert receipt['passed'] and receipt['manifest']==manifest
    assert receipt['sha256']==sha(archive)
    for directory in receipt['destinations']:
        target=Path(directory)/filename
        assert target.parent.is_dir()
        if target.exists():assert sha(target)==receipt['sha256']
        else:os.link(archive,target)
    archive.chmod(0o644);receipt['published']=True
receipt_file.write_text(json.dumps(receipt,indent=2)+'\n')
print(variant+': source offer '+mode+' complete')
