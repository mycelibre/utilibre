"""Assemble the exact Wishlist application and tools on the reviewed Trixie base."""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tarfile
import tempfile
import time

work=Path(sys.argv[1]).resolve()
resume=Path(sys.argv[2]).resolve()
scratch=Path(sys.argv[3]).resolve()
role=sys.argv[4] if len(sys.argv)>4 else 'wishlist'
patch_rallly=role=='rallly' and sys.argv[5:]==['cross-spawn']
evidence=work/'evidence'
base='gcr.io/distroless/nodejs24-debian13@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6'
roles={
    'wishlist': ('sha256:44922f37eee5b9fc89e8a7ae92692b3ab547e8b00d6d34002cfcd468ee0a065e','utilibre-wishlist-app-1','usr/src/app','1000:1000',['sh','/usr/local/bin/wishlist-entrypoint']),
    'rallly': ('sha256:a41bbaff36dbc1b2fb46a1066a3f40eac9ac029bf24e3f26187120eb7df3d772','utilibre-community-rallly-1','app','nextjs',['docker-entrypoint.sh']),
}
original,container_name,application,user,entrypoint=roles[role]
reference=f'utilibre-{role}:node24-trixie-slim-20261207'+('-r2' if patch_rallly else '')
media='application/vnd.oci.image.'
stamp='2026-12-07T19:00:00Z'
assert scratch.parent==Path('/dev/shm') and scratch.is_dir()


def docker(*args):return sp.check_output(['docker',*args],stderr=sp.PIPE,timeout=90).decode().strip()
def content(descriptor):return sp.check_output(['ctr','-n','moby','content','get',descriptor],timeout=45)
def sha(data):return 'sha256:'+hashlib.sha256(data).hexdigest()
def encoded(data):return json.dumps(data,sort_keys=True,separators=(',',':')).encode()
def descriptor(file,typ):return {'mediaType':media+typ,'digest':sha(file),'size':len(file)}
def blob(desc):return 'blobs/sha256/'+desc['digest'].split(':')[1]

def image(reference):
    info=json.loads(docker('image','inspect','-f','{{json .Descriptor}}',reference))
    manifest=json.loads(content(info['digest']))
    if 'manifests' in manifest:
        item,=(m for m in manifest['manifests'] if m.get('platform',{}).get('architecture')=='amd64' and m['platform']['os']=='linux')
        manifest=json.loads(content(item['digest']))
    return manifest,json.loads(content(manifest['config']['digest']))


def layer(output, directory, paths):
    command=['tar','--sort=name','--mtime=@1796670000','--numeric-owner','--format=posix',
             '--pax-option=delete=atime,delete=ctime','-C',str(directory),'-cf','-',*paths]
    h=hashlib.sha256()
    with sp.Popen(command,stdout=sp.PIPE) as src, output.open('wb') as dst, gzip.GzipFile(fileobj=dst,mode='wb',mtime=0,compresslevel=1,filename='') as stream:
        for chunk in iter(lambda:src.stdout.read(1024*1024),b''):
            h.update(chunk);stream.write(chunk)
        assert src.wait(timeout=45)==0
    with output.open('rb') as f:packed='sha256:'+hashlib.file_digest(f,'sha256').hexdigest()
    return {'mediaType':media+'layer.v1.tar+gzip','digest':packed,'size':output.stat().st_size},'sha256:'+h.hexdigest()


def insert(tar,name,data):
    member=tarfile.TarInfo(name);member.size=len(data);member.mode=0o644;tar.addfile(member,io.BytesIO(data))


def copy_payload(source,target):
    target.parent.mkdir(parents=True,exist_ok=True)
    if source.is_dir() and not source.is_symlink():
        shutil.copytree(source,target,symlinks=True)
        for item in target.rglob('*'):
            meta=(source/item.relative_to(target)).lstat();os.chown(item,meta.st_uid,meta.st_gid,follow_symlinks=False)
    else:shutil.copy2(source,target,follow_symlinks=False)
    meta=source.lstat();os.chown(target,meta.st_uid,meta.st_gid,follow_symlinks=False)


def rallly_support(root,overlay,temp):
    for file,user in (('passwd','nextjs'),('group','nodejs')):
        path=overlay/'etc'/file
        line,=(row for row in (root/'etc'/file).read_text().splitlines() if row.startswith(user+':'))
        fields=line.split(':')
        assert fields[2]==('100' if file=='passwd' else '101')
        assert all(row.split(':')[2]!=fields[2] for row in path.read_text().splitlines() if row)
        path.write_text(path.read_text().rstrip('\n')+'\n'+line+'\n')
    deb,=(resume/'inputs').glob('coreutils_*.deb')
    provenance=json.loads((resume/'evidence/provenance.json').read_text())
    assert sha(deb.read_bytes())=='sha256:'+provenance['packages']['coreutils']['sha256']
    extracted=temp/'coreutils';sp.run(['dpkg-deb','-R',deb,extracted],check=True,capture_output=True,timeout=30)
    copy_payload(extracted/'usr/bin/sort',overlay/'usr/bin/sort')
    entry,=(r for r in (extracted/'DEBIAN/md5sums').read_text().splitlines() if r.split()[-1]=='usr/bin/sort')
    checksum=overlay/'var/lib/dpkg/status.d/coreutils.md5sums'; checksum.write_text(checksum.read_text()+entry+'\n')


proof=json.loads((resume/'evidence/cosign.json').read_text()); assert any(x['critical']['image']['docker-manifest-digest']==base.split('@')[1] and x['optional']['Subject']=='keyless@distroless.iam.gserviceaccount.com' for x in proof)
old,old_settings=image(original); foundation,settings=image(base)
running=json.loads(docker('inspect',container_name))[0];assert running['Image']==original
assert old_settings['config']['User']==user and old_settings['config']['Entrypoint']==entrypoint
with tempfile.TemporaryDirectory(prefix='build-',dir=scratch) as temp:
    temp=Path(temp); overlay=temp/'support'; shutil.copytree(resume/'context/root',overlay,symlinks=True)
    if role=='wishlist':
        for link,target in {'pnpm':'../lib/node_modules/corepack/dist/pnpm.js','pnpx':'../lib/node_modules/corepack/dist/pnpx.js'}.items():
            (overlay/'usr/local/bin'/link).symlink_to(target)
    container=docker('create','--network','none','--read-only','--cap-drop','ALL','--entrypoint','node',original,'-e','setInterval(()=>{},1000)')
    try:
        docker('start',container); inspect=json.loads(docker('inspect',container))[0]
        assert inspect['Image']==original and inspect['State']['Running'] and not any(x['Type']=='bind' for x in inspect['Mounts'])
        root=Path('/proc')/str(inspect['State']['Pid'])/'root'
        tools=('usr/local/lib/node_modules/corepack','opt/yarn-v1.22.22','home/node')
        extras=('usr/bin/caddy','usr/bin/corepack','usr/local/bin/wishlist-entrypoint') if role=='wishlist' else ('usr/local/bin/docker-entrypoint.sh',)
        for path in tools+extras:
            copy_payload(root/path,overlay/path)
        if role=='rallly':rallly_support(root,overlay,temp)
        app_layer=temp/'application.tgz'; tools_layer=temp/'tools.tgz'
        app_root=root
        replaced_packages=[]
        if patch_rallly:
            import runpy
            install=runpy.run_path(str(Path(__file__).resolve().parents[1]/'rallly-slim/update-cross-spawn.py'))['install']
            sp.run(['cp','-a',str(root/application),str(temp/application)],capture_output=True,check=True)
            replaced_packages=install(temp/application,resume/'inputs')
            app_root=temp
        app_desc,app_diff=layer(app_layer,app_root,[application])
        tools_desc,tools_diff=layer(tools_layer,overlay,['.'])
        caddy_hash=sha((overlay/'usr/bin/caddy').read_bytes()) if role=='wishlist' else None
    finally:docker('rm','-f','-v',container)
    config=old_settings['config']; defaults={x.split('=',1)[0]:x for x in settings['config']['Env']}
    defaults.update({x.split('=',1)[0]:x for x in config['Env']})
    if role=='rallly':defaults['NODE_VERSION']='NODE_VERSION=24.23.0'
    config['Env']=list(defaults.values());settings['config']=config
    settings['created']=stamp;settings['rootfs']['diff_ids'].extend([app_diff,tools_diff])
    history=('Copy reviewed Wishlist application and pnpm metadata','Copy reviewed Wishlist migration tools, entrypoint and Caddy') if role=='wishlist' else ('Copy reviewed Rallly application and pnpm metadata','Copy reviewed Rallly entrypoint and runtime tools')
    settings['history'].extend({'created':stamp,'created_by':command} for command in history)
    cfg=encoded(settings);cfg_desc=descriptor(cfg,'config.v1+json')
    main=encoded({'schemaVersion':2,'mediaType':media+'manifest.v1+json','config':cfg_desc,'layers':[*foundation['layers'],app_desc,tools_desc]})
    main_desc={**descriptor(main,'manifest.v1+json'),'platform':{'os':'linux','architecture':'amd64'},'annotations':{'org.opencontainers.image.ref.name':reference,'io.containerd.image.name':'docker.io/library/'+reference}}
    oci=scratch/f'{role}-reviewed.oci.tar'
    with tarfile.open(oci,'w') as archive:
        insert(archive,'oci-layout',b'{"imageLayoutVersion":"1.0.0"}')
        insert(archive,'index.json',encoded({'schemaVersion':2,'manifests':[main_desc]}))
        insert(archive,blob(main_desc),main);insert(archive,blob(cfg_desc),cfg)
        for item in foundation['layers']:
            with sp.Popen(['ctr','-n','moby','content','get',item['digest']],stdout=sp.PIPE) as proc:
                member=tarfile.TarInfo(blob(item));member.mode=0o644;member.size=item['size'];archive.addfile(member,proc.stdout);assert proc.wait(timeout=45)==0
        for item,path in ((app_desc,app_layer),(tools_desc,tools_layer)):
            member=tarfile.TarInfo(blob(item));member.mode=0o644;member.size=item['size']
            with path.open('rb') as stream:archive.addfile(member,stream)
    record={'baseline':original,'signedBase':base,'manifest':main_desc['digest'],'archive':str(oci),'reference':reference,'applicationLayer':app_desc,
            'toolsLayer':tools_desc,'caddySha256':caddy_hash,'baselineCompressedBytes':sum(i['size'] for i in old['layers']),
            'stagedCompressedBytes':sum(i['size'] for i in foundation['layers'])+app_desc['size']+tools_desc['size']}
    if replaced_packages:
        record['replacedCrossSpawnPackages']=replaced_packages
    (evidence/f'{role}-staged-oci.json').write_text(json.dumps(record,indent=2)+'\n');print(main_desc['digest'],flush=True)
