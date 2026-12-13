"""Compare filesystem inventory, image configuration and exact private scans."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import subprocess as sp
import sys


work = Path(sys.argv[1])
load = lambda file: json.loads(file.read_bytes())
provenance = load(work / 'evidence/provenance.json')
base = provenance['application']
oci = len(sys.argv) > 2 and sys.argv[2] == '--oci'
if oci:
    archive = load(work / 'evidence/staged-oci.json')
    candidate = archive['manifest']
    scratch = Path(archive['archive']).parent
    layout = scratch / 'layout'
    extracted = scratch / 'native-bundle/rootfs'
else:
    candidate = (work / 'resume-id').read_text().strip()


def docker(*args):
    return sp.check_output(['docker', *args], stderr=sp.PIPE, timeout=180)


def image(reference):
    return json.loads(docker('image', 'inspect', reference))[0]


def payload(reference=None, filesystem=None):
    command = r'''
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const prefix=process.argv[1]||'';
function walk(p){
 const s=fs.lstatSync(p);const mode=s.mode&0o7777;
 if(s.isSymbolicLink())return [[p,"link",mode,s.uid,s.gid,fs.readlinkSync(p)]];
 if(s.isDirectory())return fs.readdirSync(p).sort().flatMap(n=>(p===prefix+'/app' && n==='data')?[]:walk(path.join(p,n)));
 const h=crypto.createHash('sha256').update(fs.readFileSync(p));
 return [[p,"file",mode,s.uid,s.gid,h.digest('hex')]];
}
for(const root of ['/app','/opt/yarn-v1.22.22','/usr/local/lib/node_modules/corepack','/usr/local/bin/docker-entrypoint.sh'])
for(const row of walk(prefix+root)){row[0]=row[0].slice(prefix.length);console.log(JSON.stringify(row));}'''
    if filesystem is not None:
        data = sp.check_output(['node', '-e', command, filesystem], timeout=180)
    else:
        data = docker('run', '--rm', '--read-only', '--network', 'none', '--user', '0:0', '--cap-drop', 'ALL',
                  '--cap-add', 'DAC_OVERRIDE', '--ulimit', 'nofile=65536:65536', '--entrypoint', 'node', reference, '-e', command)
    return {row[0]:row[1:] for row in map(json.loads, data.splitlines())}


def scan(reference, file, config=None):
    data = load(file)
    if config is None:
        assert data['Metadata']['ImageID'] == reference
    else:
        assert Path(data['ArtifactName']).resolve() == layout and data['Metadata']['OS']['Family'] == 'debian'
        assert data['Metadata'].get('ImageID', config) in ('', config, reference)
    return Counter((r['Type'], v['PkgName'], v['VulnerabilityID'], v['Severity'], v.get('PkgPath', ''))
                   for r in data['Results'] for v in r.get('Vulnerabilities') or [])


def check_blob(spec):
    path = layout / 'blobs/sha256' / spec['digest'].split(':')[1]
    with path.open('rb') as stream:
        assert path.stat().st_size == spec['size']
        assert 'sha256:' + hashlib.file_digest(stream, 'sha256').hexdigest() == spec['digest']
    return path


a = image(base)
if oci:
    selected, = (m for m in load(layout / 'index.json')['manifests'] if m['digest'] == candidate)
    manifest = load(check_blob(selected))
    for layer in manifest['layers']:
        check_blob(layer)
    settings = load(check_blob(manifest['config']))
    b = {'Architecture': settings['architecture'], 'Config': settings['config'],
         'Size': sum(layer['size'] for layer in manifest['layers'])}
else:
    b = image(candidate)
assert a['Architecture'] == b['Architecture']
for field in ('User', 'Entrypoint', 'Cmd', 'Healthcheck', 'WorkingDir', 'ExposedPorts'):
    assert a['Config'].get(field) == b['Config'].get(field), field
if oci:
    running = json.loads(docker('inspect', 'utilibre-expanded-resume-1'))[0]
    assert running['Image'] == base and running['State']['Running']
    original = payload(filesystem=Path('/proc') / str(running['State']['Pid']) / 'root')
else:
    original = payload(base)
updated = payload(filesystem=extracted) if oci else payload(candidate)
changed = {p for p in set(original) | set(updated) if original.get(p) != updated.get(p)}
metadata = {'/app/pnpm-lock.yaml', '/app/pnpm-workspace.yaml', '/app/node_modules/.modules.yaml', '/app/node_modules/.pnpm/lock.yaml'}
slots = tuple(f'/app/node_modules/.pnpm/cross-spawn@{v}/' for v in ('7.0.6', '7.1.1'))
for p in changed:
    if p in metadata:
        assert original[p][:-1] == updated[p][:-1], p
        continue
    if p.startswith(slots):
        continue
    old, new = original.get(p), updated.get(p)
    assert old and old[0] == 'link' and new == [*old[:-1], old[-1].replace('cross-spawn@7.0.6/', 'cross-spawn@7.1.1/')], p
assert metadata <= changed
assert not any(p.startswith(slots[0]) for p in updated)
for file in (work / 'context/review/cross-spawn').rglob('*'):
    if file.is_file():
        relative = file.relative_to(work / 'context/review/cross-spawn')
        assert updated[slots[1] + 'node_modules/cross-spawn/' + str(relative)][-1] == hashlib.sha256(file.read_bytes()).hexdigest()
before = scan(base, work / 'scans/resume-base.json')
after = scan(candidate, work / 'scans/resume-oci.json', manifest['config']['digest']) if oci else scan(candidate, work / 'scans/resume-candidate.json')
added, removed = after - before, before - after
assert before.total() > after.total()
assert not any(row[3] in {'HIGH', 'CRITICAL'} for row in added), list(added)
assert not any(row[1] == 'cross-spawn' and row[3] in {'HIGH', 'CRITICAL'} for row in after)
result = {'baseline': base, 'candidate': candidate, 'baselineBytes': a['Size'], 'candidateBytes': b['Size'],
          'sizeMetric': 'compressed layer bytes from OCI manifest' if oci else 'Docker image size',
          'verifiedApplicationFiles': len(updated), 'reviewedApplicationChanges': sorted(changed),
          'baselineOccurrenceCount': before.total(), 'candidateOccurrenceCount': after.total(),
          'removed': sorted(removed.elements()), 'added': sorted(added.elements()),
          'remainingHighOrCritical': sorted(row for row in after if row[3] in {'HIGH', 'CRITICAL'}),
          'remaining': sorted(after.elements()), 'canonicalWrites': False}
(work / ('evidence/resume-oci-scope.json' if oci else 'evidence/resume-scope.json')).write_text(json.dumps(result, indent=2) + '\n')
print(f'Candidate {candidate} passed parity and scan. {before.total()} to {after.total()} occurrences.')
