"""Check Wishlist payload parity and compare independent scans of exact artifacts."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import stat
import subprocess as sp
import sys

work=Path(sys.argv[1]); role=sys.argv[2] if len(sys.argv)>2 else 'wishlist'; evidence=work/'evidence'; read=lambda p:json.loads(p.read_bytes())
assert role in {'wishlist','rallly'}
review=read(evidence/f'{role}-staged-oci.json'); scratch=Path(review['archive']).parent; layout=scratch/'layout'; candidate=scratch/'native-bundle/rootfs'
baseline=review['baseline']; manifest_id=review['manifest']
container='utilibre-wishlist-app-1' if role=='wishlist' else 'utilibre-community-rallly-1'
info=json.loads(sp.check_output(['docker','inspect',container]))[0];assert info['Image']==baseline and info['State']['Health']['Status']=='healthy'
original=Path('/proc')/str(info['State']['Pid'])/'root'


def digest(file):
    with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()


def payload(root):
    roots=['usr/local/lib/node_modules/corepack','opt/yarn-v1.22.22','home/node']
    if role=='wishlist':
        roots+=['usr/src/app','usr/bin/caddy','usr/bin/corepack','usr/local/bin/wishlist-entrypoint']
        ignored={Path('usr/src/app/data'),Path('usr/src/app/uploads')}
    else:
        roots+=['app','usr/local/bin/docker-entrypoint.sh']
        ignored={Path('app/apps/web/.next/cache')}
    result={}
    def walk(p):
        relative=p.relative_to(root)
        if relative in ignored:return
        attrs=p.lstat(); props=(attrs.st_mode,attrs.st_uid,attrs.st_gid)
        if stat.S_ISLNK(attrs.st_mode):result[str(relative)]=(*props,str(p.readlink()))
        elif stat.S_ISDIR(attrs.st_mode):
            for f in p.iterdir():walk(f)
        elif stat.S_ISREG(attrs.st_mode):result[str(relative)]=(*props,digest(p))
        else:raise AssertionError(relative)
    for directory in roots:walk(root/directory)
    return result


def blob(desc):
    path=layout/'blobs/sha256'/desc['digest'].split(':')[1];assert path.stat().st_size==desc['size'] and 'sha256:'+digest(path)==desc['digest'];return path


index=read(layout/'index.json'); chosen,=(m for m in index['manifests'] if m['digest']==manifest_id)
manifest=read(blob(chosen));settings=read(blob(manifest['config']))
for item in manifest['layers']:blob(item)
original_config=json.loads(sp.check_output(['docker','image','inspect',baseline]))[0]['Config']
for key in ('User','Entrypoint','Cmd','WorkingDir','Healthcheck','ExposedPorts','StopSignal'):
    assert settings['config'].get(key)==original_config.get(key),key
left,right=payload(original),payload(candidate)
replaced_packages=review.get('replacedCrossSpawnPackages',[])
if replaced_packages:
    import tarfile
    with tarfile.open(work/'inputs/cross-spawn-7.1.1.tgz') as vendor:
        expected={m.name.removeprefix('package/'):hashlib.sha256(vendor.extractfile(m).read()).hexdigest()
                  for m in vendor if m.isfile()}
    for package in replaced_packages:
        prefix='app/'+package+'/'
        actual={p.removeprefix(prefix):receipt[-1] for p,receipt in right.items() if p.startswith(prefix)}
        assert actual==expected,package
unchanged=lambda p:not any(p.startswith('app/'+package+'/') for package in replaced_packages)
differences=[p for p in left.keys()|right.keys() if unchanged(p) and left.get(p)!=right.get(p)]
assert not differences,differences[:30]

def occurrences(scan):
    return Counter((r['Type'],v['PkgName'],v['VulnerabilityID'],v['Severity'],v.get('PkgPath','')) for r in scan['Results'] for v in r.get('Vulnerabilities') or [])

old=read(work/'scans'/f'{role}-base.json');new=read(work/'scans'/f'{role}-oci.json')
assert old['Metadata']['ImageID']==baseline and Path(new['ArtifactName']).resolve()==layout
assert new['Metadata'].get('ImageID',manifest['config']['digest']) in ('',manifest['config']['digest'],manifest_id)
a,b=occurrences(old),occurrences(new);added=b-a;removed=a-b
assert b.total()<a.total() and not any(r[3] in {'HIGH','CRITICAL'} for r in added),list(added)
result={'baseline':baseline,'manifest':manifest_id,'verifiedPaths':len(left),'baselineFindings':a.total(),'candidateFindings':b.total(),
        'added':sorted(added.elements()),'removed':sorted(removed.elements()),'remainingHighOrCritical':sorted(r for r in b if r[3] in {'HIGH','CRITICAL'}),
        'archive':review['archive'],'caddySha256':review['caddySha256'],'canonicalWrites':False}
(evidence/f'{role}-oci-scope.json').write_text(json.dumps(result,indent=2)+'\n');print(manifest_id,len(left),a.total(),b.total(),len(added))
