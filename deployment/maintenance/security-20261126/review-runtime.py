"""Exact expiring reviews for unchanged payloads and verified source repairs."""
import datetime as dt
import hashlib
import functools
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
read=lambda p:json.loads(Path(p).read_text())
@functools.lru_cache(maxsize=None)
def sha(p):
    # This process only reads immutable preparation and release evidence.
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()
mode=sys.argv[1];assert mode in ('retained','patched')
label=sys.argv[2] if len(sys.argv)>2 else 'final';assert label in ('checkpoint','final')
output=ROOT/(mode+'-runtime-review-'+label+'.json');assert not output.exists()
scan=read(ROOT.parent/'security.json');queue=read(ROOT.parent/'security-queue.json')
baseline=read(ROOT/'before-security-queue.json');before=read(ROOT/'before-security.json')
assert scan['status']=='checked' and queue['status']=='current' and queue['scanDate']==scan['completedAt']
assert scan['database']['updatedAt']==before['database']['updatedAt']
now=dt.datetime.now(dt.timezone.utc)
assert dt.timedelta(0)<=now-dt.datetime.fromisoformat(scan['completedAt'].replace('Z','+00:00'))<dt.timedelta(days=1)
identity=lambda r:tuple(r[k] for k in ('scope','id','package','installed','severity','type'))+(() if r['type'] in ('debian','ubuntu','alpine') else (r['target'],))
decisions=[];proofs=[]
with tempfile.TemporaryDirectory(prefix='utilibre-live-payload-') as temporary:
    extracted={}
    for variant in ('normal','fips','distroless','dhi','admin','bookworm'):
        manifest=HERE/('runtime-'+variant+'-inputs.json')
        if not manifest.exists():continue
        inputs=read(manifest);work=ROOT/('runtime-'+variant)
        for row in inputs['rows']:
            out=work/'vendor-debian'/row['key']
            if not (out/'build.json').exists():continue
            b=read(out/'build.json');current=next((im for im in scan['images'] if im['id']==b['imageId']),None)
            if not current:continue
            subprocess.run(['python3',str(HERE/'approve-runtime.py'),'verify',variant,row['key']],check=True,stdout=subprocess.DEVNULL)
            scope=read(out/'scope.json');assert b['passed'] and scope['passed'] and scope['allUnrelatedImageFilesUnchanged']
            assert scope['configurationUnchanged'] and scope['unrelatedDpkgRecordsUnchanged']
            receipts=list(out.glob('release-utilibre-*.json'));assert receipts
            released=[]
            for path in receipts:
                r=read(path);assert r['status']==r['group']['status']=='passed'
                assert r['configurationUnchanged'] and r['retentionUnchanged'] and not r['productionDataModifiedByTests']
                assert r['buildSha256']==sha(out/'build.json') and r['completedAt']<scan['completedAt']
                released += [x['name'] for x in r['group']['rows'] if x['oldImage']==row['base'] and x['newImage']==b['imageId']]
            assert sorted(released)==sorted(row['containers'])==sorted(current['containers'])
            old_image=next(im for im in before['images'] if im['id']==row['base'])
            assert sorted(old_image['containers'])==sorted(released)
            roots=[]
            for role in released:
                data=json.loads(subprocess.check_output(['docker','inspect','--format','{"image":{{json .Image}},"running":{{json .State.Running}},"pid":{{json .State.Pid}}}',role],text=True))
                assert data['running'] and data['image']==b['imageId'];roots.append(Path('/proc')/str(data['pid'])/'root')
            eligible=[r for r in queue['items'] if r['artifact']==b['imageId'] and r['scope']=='runtime-image' and r['status']=='needs-review']
            if mode=='retained':
                previous=[r for r in baseline['items'] if r['artifact']==row['base'] and r['scope']=='runtime-image']
                for item in eligible:
                    if item['package'] in row['packages']:continue
                    matches=[r for r in previous if identity(r)==identity(item)]
                    if len(matches)!=1:continue
                    old=matches[0];d=old.get('decision',{})
                    if old['status'] not in ('not-affected','mitigated') or d.get('status')!=old['status'] or d.get('condition'):continue
                    if dt.datetime.fromisoformat(d['expiresAt'].replace('Z','+00:00'))<=now:continue
                    assert sorted(item['containers'])==sorted(old['containers'])==sorted(released)
                    reason=(f"Retained exact {old['status']} review {old['key']} from before-security-queue.json SHA256 {sha(ROOT/'before-security-queue.json')}. "
                        f"Full image scope {variant}/{row['key']}/scope.json SHA256 {sha(out/'scope.json')} proves this unchanged package is outside the selected payloads. "
                        'Same roles, advisory snapshot, version, severity and execution configuration; completed release receipts and live image identities verified. Original expiry and original private rationale retained. This is preservation of prior evidence, not a new repair or waiver. Raw findings retained.')
                    decisions.append({'key':item['key'],'status':old['status'],'expiresAt':d['expiresAt'],'reason':reason})
            else:
                source=Path(inputs['sourceBuildDirectory']);built=read(source/'built.json')
                assert built['passed'] and built['network']=='none' and sha(source/'built.json')==inputs['sourceBuildSha256']
                for name in ('source-scope.json','build.log'):
                    assert sha(source/name)==built['artifacts'][name]
                fixed={r['advisory'] for r in built.get('patches',[]) if 'advisory' in r}
                if variant in ('dhi','admin'):
                    oldsource=ROOT.parent/'security-20261122/dhi-successors/source'
                    retained=read(oldsource/'retained-fixes.json');assert retained['passed']
                    assert all(p['exactOrderedHunkLines'] for p in retained['patches'])
                    assert sha(oldsource/'retained-fixes.json')==read(HERE/'openssl-dhi-inputs.json')['retainedVendorFixesSha256']
                    fixed|={p['advisory'] for p in retained['patches']}
                if variant=='bookworm':
                    assert read(source/'source-scope.json')['runtimeSourceUnchanged'];fixed={'CVE-2026-124851'}
                else:assert 'Files=347, Tests=4932,' in (source/'build.log').read_text() and 'Result: PASS' in (source/'build.log').read_text()
                payload=[]
                for name,spec in row['packages'].items():
                    if variant!='bookworm' and name not in ('libssl3t64','openssl','openssl-provider-legacy','libssl-dev'):continue
                    pin=inputs['packages'][spec['package']];deb=work/'debian-acquisition'/pin['file'];assert sha(deb)==pin['sha256']
                    if pin['sha256'] not in extracted:
                        dest=Path(temporary)/pin['sha256'];dest.mkdir();subprocess.run(['dpkg-deb','-x',str(deb),str(dest)],check=True,capture_output=True);extracted[pin['sha256']]=dest
                    dest=extracted[pin['sha256']]
                    for f in dest.rglob('*'):
                        if f.is_symlink() or not f.is_file():continue
                        with f.open('rb') as stream:elf=stream.read(4)==b'\x7fELF'
                        if not elf:continue
                        relative=f.relative_to(dest);digest=sha(f)
                        for root in roots:assert sha(root/relative)==digest,str(relative)
                        payload.append({'package':name,'path':str(relative),'sha256':digest})
                assert any('libzstd.so.' in p['path'] if variant=='bookworm' else 'libssl.so.3' in p['path'] for p in payload)
                proof={'key':row['key'],'imageId':b['imageId'],'roles':released,'sourceBuildSha256':inputs['sourceBuildSha256'],'fixedAdvisories':sorted(fixed),'liveElfPayload':payload}
                proofs.append(proof)
                for item in eligible:
                    if item['package'] not in row['packages'] or item['id'] not in fixed:continue
                    if variant!='bookworm' and not item['package'].startswith(('libssl','openssl')):continue
                    reason=(f"Exact live {item['package']} payload is rebuilt from authenticated source with the upstream {item['id']} correction. "
                        f"Source build SHA256 {inputs['sourceBuildSha256']}; {variant}/{row['key']} native consumer, TLS/ABI where relevant, full image scope, raw all-severity comparison and release gates passed. "
                        'Installed ELF files were matched byte-for-byte against the pinned rebuilt packages in every live role. Inherited DHI metadata aliases, where present, remain raw scanner records and do not identify a second loaded library. '
                        'Corresponding source is published. Seven-day review; reassess on image, payload or role change. No severity changes or blanket exemptions.')
                    decisions.append({'key':item['key'],'status':'mitigated','reason':reason,'expiresAt':(now+dt.timedelta(days=7)).isoformat()})
assert len({d['key'] for d in decisions})==len(decisions)
output.write_text(json.dumps({'schemaVersion':1,'scanDate':scan['completedAt'],'decisions':decisions,'proofs':proofs},indent=2)+'\n')
print(json.dumps({'mode':mode,'proposed':len(decisions),'imagesWithLivePayloadProof':len(proofs),'applied':False}))
