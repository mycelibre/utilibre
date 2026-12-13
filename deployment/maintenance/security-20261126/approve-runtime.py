"""Bind authorization to exact completed evidence, including native source fixes."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
mode,variant,key=sys.argv[1:]
assert mode in ('approve','verify') and variant in ('normal','fips','distroless','dhi','bookworm','admin')
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
read=lambda p:json.loads(Path(p).read_text())
manifest=HERE/('runtime-'+variant+'-inputs.json')
inputs=read(manifest);row=next(r for r in inputs['rows'] if r['key']==key)
work=ROOT/('runtime-'+variant);out=work/'vendor-debian'/key
build=read(out/'build.json')
assert build['passed'] and build['base']==row['base'] and build['candidate']==row['candidate']
assert build['configurationUnchanged'] and build['unrelatedPackagesUnchanged']
evidence={}
names=['build.json','scope.json','application.json','scan-gate.json','after-scan.json']
extras=['native-tls.json','upstream-regression.json'] if variant!='bookworm' else ['zstd-abi.json']
if variant=='fips':extras+=['fips-native.json']
if variant in ('distroless','admin'):extras+=['full-scope.json','consumer.json']
if variant=='dhi' and key.endswith('exporter'):extras+=['font-native.json']
for name in names+extras:
    data=read(out/name)
    if name!='after-scan.json':
        assert data['passed'],name
        assert data['imageId']==build['imageId'],name
        if 'base' in data:assert data['base']==row['base'],name
        else:assert name=='application.json',name
    evidence[name]=sha(out/name)
scope=read(out/'scope.json')
assert all(scope[n] for n in ('allUnrelatedImageFilesUnchanged','configurationUnchanged','unrelatedDpkgRecordsUnchanged'))
scan=read(out/'scan-gate.json')
assert not scan['newFindings'] and scan['rawScanSha256']==evidence['after-scan.json']
assert scan['databaseSha256']==inputs['database']['databaseSha256']
assert 0<=(datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(scan['advisoryUpdatedAt'].replace('Z','+00:00'))).total_seconds()<48*3600
sourcevariant={'distroless':'normal','admin':'dhi','bookworm':'zstd-bookworm'}.get(variant,variant)
offer=read(ROOT/(sourcevariant+'-source-offer.json'))
assert offer['passed'] and offer['published'] and offer['sourceBuildSha256']==inputs['sourceBuildSha256']
assert sha(Path(inputs['sourceBuildDirectory'])/'built.json')==inputs['sourceBuildSha256']
if variant=='bookworm':
    supplemental=read(Path(inputs['sourceBuildDirectory'])/'supplemental-native.json')
    assert supplemental['passed'] and supplemental['sourceBuildSha256']==inputs['sourceBuildSha256']
    assert len(supplemental['checks'])==3 and supplemental['network']=='none'
for directory in offer['destinations']:assert sha(Path(directory)/offer['file'])==offer['sha256']
inventory=work/'dpkg-image-inventory'/(row['base'][7:]+'.json')
assert read(inventory)['complete'] and read(inventory)['image']==row['base']
review={'releaseApproval':'approved','reviewedEvidence':{n:evidence[n] for n in names},
        'additionalEvidence':{n:evidence[n] for n in extras},'sourceArchiveSha256':offer['sha256'],
        'completeInventorySha256':sha(inventory),
        'retainedTargetedFindingsSha256':hashlib.sha256(json.dumps(scan['remainingTargetedFindings'],separators=(',',':'),ensure_ascii=False).encode()).hexdigest()}
if variant=='bookworm':
    review['supplementalNativeSha256']=sha(Path(inputs['sourceBuildDirectory'])/'supplemental-native.json')
if mode=='approve':
    assert row['releaseApproval']=='not-approved'
    row.update(review)
    temporary=manifest.with_suffix('.tmp');temporary.write_text(json.dumps(inputs,indent=2)+'\n');temporary.replace(manifest)
else:
    for k,v in review.items():assert row[k]==v,k
print(key+': exact candidate evidence '+mode+' passed; no vulnerability exemptions')
