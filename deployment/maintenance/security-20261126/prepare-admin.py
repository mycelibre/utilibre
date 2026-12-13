"""Exact two-package update for the package-manager-free DHI admin runtime."""
import hashlib
import json
import os
from pathlib import Path
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
code=(HERE/'prepare-yopass.py').read_text()
def replace(a,b):
    global code
    assert code.count(a)==1,(a[:80],code.count(a))
    code=code.replace(a,b)
code=code.replace('runtime-distroless','runtime-admin').replace('community-yopass','expanded-penpot-admin-console')
code=code.replace("source=read(HERE/'runtime-normal-inputs.json')","source=read(HERE/'runtime-dhi-inputs.json')")
code=code.replace("ROOT/'runtime-normal/", "ROOT/'runtime-dhi/")
replace("'packages':{'libssl3t64':{'installed':'3.5.9-1~deb13u1+utilibre1','package':'libssl3t64'},\n                 'libzstd1':{'installed':'1.5.7+dfsg-1','package':'libzstd1'}}", "'packages':{n:{'installed':'3.5.7-1~deb13u2+dhi0','package':n} for n in ('libssl3t64','openssl-provider-legacy')}")
start=code.index("    cid=docker('create','--entrypoint','/unused',row['base'])")
end=code.index("    run(['dpkg-deb','-x'",start)
code=code[:start]+"""    old=old_records[name]
    assert 'Package: '+name+'\\n' in old and '\\nVersion: '+p['installed']+'\\n' in old
"""+code[end:]
replace("for name,p in row['packages'].items():", """cid=docker('create','--entrypoint','/unused',row['base'])
try:packed=run(['docker','cp',cid+':/var/lib/dpkg','-'])
finally:docker('rm','-v',cid)
with tarfile.open(fileobj=io.BytesIO(packed)) as tar:
    metadata={m.name.removeprefix('dpkg/'):tar.extractfile(m).read() for m in tar if m.isfile()}
old_records={b.splitlines()[0].removeprefix('Package: '):b+'\\n' for b in metadata['status'].decode().strip().split('\\n\\n')}
new_records=dict(old_records)
removed_metadata=[]
packages={n:{'installed':next(l[9:] for l in b.splitlines() if l.startswith('Version: ')),'selection':'install'} for n,b in old_records.items()}
(work/'dpkg-image-inventory'/(row['base'][7:]+'.json')).write_text(json.dumps({'image':row['base'],'packages':packages,'complete':True,'statusSha256':hashlib.sha256(metadata['status']).hexdigest(),'network':'none'},indent=2)+'\\n')
for name,p in row['packages'].items():""")
replace("    shutil.copyfile(control/'control',status/name);shutil.copyfile(control/'md5sums',status/(name+'.md5sums'))", """    # Both native status and inherited status.d aliases describe the exact
    # newly installed payload. Unselected records are preserved byte-for-byte.
    text=(control/'control').read_text()
    assert text.startswith('Package: '+name+'\\n') and '\\nVersion: '+pin['version']+'\\n' in text
    new_records[name]=text.replace('Package: '+name+'\\n','Package: '+name+'\\nStatus: install ok installed\\n',1).rstrip()+'\\n'
    shutil.copyfile(control/'control',status/name);shutil.copyfile(control/'md5sums',status/(name+'.md5sums'))
    info=overlay/'var/lib/dpkg/info';info.mkdir(parents=True,exist_ok=True)
    for suffix in ('md5sums','shlibs'):
        assert 'info/'+name+'.'+suffix in metadata
        if (control/suffix).exists():shutil.copyfile(control/suffix,info/(name+'.'+suffix))
        else:
            assert name=='openssl-provider-legacy' and suffix=='shlibs'
            assert metadata['info/'+name+'.'+suffix]==b'libzstd 1 libzstd1 (>= 1.5.5)\\nudeb: libzstd 1 libzstd1-udeb (>= 1.5.5)\\n'
            removed_metadata.append('var/lib/dpkg/info/'+name+'.'+suffix)
    listing=run(['dpkg-deb','--fsys-tarfile',str(deb)])
    with tarfile.open(fileobj=io.BytesIO(listing)) as tar:
        files=['/'+m.name.removeprefix('./').rstrip('/') for m in tar]
    assert 'info/'+name+'.list' in metadata
    (info/(name+'.list')).write_text('\\n'.join(files)+'\\n')
""")
replace("allowed={str(p.relative_to(overlay)) for p in overlay.rglob('*')}", """assert {n:v for n,v in old_records.items() if n not in row['packages']}=={n:v for n,v in new_records.items() if n not in row['packages']}
(overlay/'var/lib/dpkg/status').write_text('\\n'.join(new_records.values())+'\\n')
allowed={str(p.relative_to(overlay)) for p in overlay.rglob('*')}|set(removed_metadata)""")
replace("(context/'Dockerfile').write_text('FROM '+row['base']+'\\nCOPY overlay/ /\\n')", """cleanup='const fs=require(\"fs\");for(const p of '+json.dumps(removed_metadata)+')fs.unlinkSync(\"/\"+p);'
original_user=json.loads(docker('image','inspect','--format','{{json .Config.User}}',row['base']))
assert original_user and all(c.isalnum() or c in ':_-' for c in original_user)
(context/'Dockerfile').write_text('FROM '+row['base']+'\\nCOPY overlay/ /\\nUSER 0\\nRUN '+json.dumps(['node','-e',cleanup])+'\\nUSER '+original_user+'\\n')""")
replace("    assert version.startswith(b'OpenSSL 3.5.') and b'Library: OpenSSL 3.5.9' in version", "    assert version.startswith(b'OpenSSL 3.5.7') and (b'Library: OpenSSL 3.5.9' in version if im==candidate else b'OpenSSL 3.5.7' in version)")
start=code.index("    assert run(['docker','run',*limits,'-v',str(ROOT/'fixtures/zstd-native')")
end=code.index('\n',start)
code=code[:start]+code[end:]
replace("('libssl.so.3','libcrypto.so.3','libzstd.so.1')", "('libssl.so.3','libcrypto.so.3')")
replace("'checks':11", "'checks':4")
replace("print('Yopass: two library payloads, complete image scope, three ABIs and 11 native checks pass')", """(out/'scope.json').write_text((out/'full-scope.json').read_text())
print('Penpot admin: exact DHI SSL/provider payloads, consistent package records, full scope and two ABIs pass')""")
work=ROOT/'runtime-admin';work.mkdir(exist_ok=True)
adapter=work/'prepare.py';assert not adapter.exists();adapter.write_text(code)
exec(compile(code,str(adapter),'exec'),{'__file__':str(HERE/'prepare-yopass.py'),'__name__':'__main__'})
