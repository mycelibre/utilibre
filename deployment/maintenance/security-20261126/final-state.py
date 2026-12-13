"""Record the final live state after all releases and fresh exact reviews."""
import collections
import concurrent.futures
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
stage=sys.argv[1] if len(sys.argv)>1 else 'postboot'
assert stage in ('preboot','postboot')
prefix='preboot' if stage=='preboot' else 'final'
output=ROOT/(prefix+'-state.json');assert not output.exists()
scan=read(ROOT.parent/'security.json');queue=read(ROOT.parent/'security-queue.json')
assert scan['status']=='checked' and queue['status']=='current' and scan['completedAt']==queue['scanDate']
now=dt.datetime.now(dt.timezone.utc)
assert dt.timedelta(0)<=now-dt.datetime.fromisoformat(scan['completedAt'].replace('Z','+00:00'))<dt.timedelta(hours=1)
assert all(x['status']=='checked' for x in scan['images'])
pending=[x for x in queue['items'] if x['status'] not in ('mitigated','not-affected')]
urgent=[x for x in pending if x['severity'] in ('HIGH','CRITICAL')]
acl_urgent=[x for x in urgent if x['id']=='CVE-2026-54369']
assert len(acl_urgent)==30 and all(x['severity']=='HIGH' for x in acl_urgent)
remaining_kernel=[x for x in urgent if x['id']!='CVE-2026-54369']
if stage=='preboot':
    assert len(remaining_kernel)==19 and all(x['scope']=='host-running-kernel' and x['severity']=='HIGH' and x['fixed']=='6.12.118-1' for x in remaining_kernel)
else:
    assert not remaining_kernel
    prepared=read(ROOT/'kernel-reboot/prepared.json')
    assert os.uname().release==prepared['targetKernel']
    assert Path('/proc/sys/kernel/random/boot_id').read_text().strip()!=prepared['oldBootId']
images=[];roles=[];receipts={}
for variant in ['normal','fips','distroless','dhi','admin','bookworm']:
    inputs=read(HERE/('runtime-'+variant+'-inputs.json'))
    for row in inputs['rows']:
        out=ROOT/('runtime-'+variant)/'vendor-debian'/row['key'];b=read(out/'build.json')
        subprocess.run(['python3',str(HERE/'approve-runtime.py'),'verify',variant,row['key']],check=True,stdout=subprocess.DEVNULL)
        assert sorted(next(x['containers'] for x in scan['images'] if x['id']==b['imageId']))==sorted(row['containers'])
        released=[]
        for p in out.glob('release-utilibre-*.json'):
            r=read(p);assert r['status']==r['group']['status']=='passed' and r['completedAt']<scan['completedAt']
            assert r['configurationUnchanged'] and r['retentionUnchanged'] and not r['productionDataModifiedByTests']
            assert r['buildSha256']==sha(out/'build.json')
            released += [x['name'] for x in r['group']['rows'] if x['newImage']==b['imageId']]
            receipts[str(p.relative_to(ROOT))]=sha(p)
        assert sorted(released)==sorted(row['containers'])
        images.append(b['imageId']);roles+=released
assert len(images)==len(set(images))==31 and len(roles)==len(set(roles))==37
font=read(HERE/'fontenc-release-inputs.json')['rows'][0]
fontdir=ROOT/'fontenc/fourget';fontbuild=read(fontdir/'build.json')
for name,digest in font['reviewedEvidence'].items():assert sha(fontdir/name)==digest
fontrelease=read(fontdir/'release-utilibre-reader-evaluation.json')
assert fontrelease['status']==fontrelease['group']['status']=='passed' and fontrelease['completedAt']<scan['completedAt']
assert next(x['containers'] for x in scan['images'] if x['id']==fontbuild['imageId'])==font['containers']
receipts['fontenc/fourget/release-utilibre-reader-evaluation.json']=sha(fontdir/'release-utilibre-reader-evaluation.json')
names=[n for x in scan['images'] for n in x['containers']];assert len(names)==178
expected={n:x['id'] for x in scan['images'] for n in x['containers']}
for n in names:
    state=json.loads(subprocess.check_output(['docker','inspect','--format',
        '{"image":{{json .Image}},"running":{{json .State.Running}},"health":{{if .State.Health}}{{json .State.Health.Status}}{{else}}null{{end}}}',n]))
    assert state['running'] and state['image']==expected[n] and state['health']!='unhealthy',n
assert not subprocess.check_output(['systemctl','list-units','--state=failed','--no-legend','--no-pager'],text=True).strip()
subprocess.run(['systemctl','is-active','--quiet','utilibre-edge-firewall.service'],check=True)
subprocess.run(['/usr/local/sbin/utilibre-edge-firewall','status'],check=True,stdout=subprocess.DEVNULL)
stale=[]
for p in Path('/proc').iterdir():
    if not p.name.isdigit():continue
    try:lines=(p/'maps').read_text().splitlines()
    except (FileNotFoundError,ProcessLookupError):continue
    if any('(deleted)' in l and ('/libssl.so.' in l or '/libcrypto.so.' in l) for l in lines):stale.append(p.name)
assert not stale,stale
hostversion=read(HERE/'openssl-normal-inputs.json')['candidateVersion']
hostpackages=dict(line.split('=',1) for line in subprocess.check_output(['dpkg-query','-W','-f','${Package}=${Version}\n',
    'libssl3t64','openssl-provider-legacy','openssl','libssl-dev'],text=True).splitlines())
assert len(hostpackages)==4 and set(hostpackages.values())=={hostversion}
ns=read(ROOT/'user-namespaces/release.json')
assert sha(ns['policy'])==ns['policySha256'] and Path('/proc/sys/kernel/unprivileged_userns_clone').read_text().strip()=='0'
spec=importlib.util.spec_from_file_location('boundary',HERE/'harden-user-namespaces.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
boundaries=module.inspect_boundaries()
modules={l.split()[0] for l in Path('/proc/modules').read_text().splitlines()}
kernel=read(ROOT/'kernel-coverage'/('review-'+stage)/'proof.json');assert kernel['kernel']==os.uname().release
assert kernel['bootId']==Path('/proc/sys/kernel/random/boot_id').read_text().strip()
assert not modules&set(kernel['disabledModules'])
for p,digest in kernel['files'].items():assert sha(p)==digest
assert Path('/proc/sys/kernel/core_pattern').read_text().strip()=='|/bin/false'
assert Path('/proc/sys/fs/suid_dumpable').read_text().strip()=='0'
baseline=read(ROOT/'host-openssl/public-health.json')['rows']
def check(row):
    p=subprocess.run(['curl','--silent','--show-error','--location','--max-redirs','5','--max-time','20',
        '--output','/dev/null','--write-out','%{http_code}',row['url']],capture_output=True,text=True)
    return {'url':row['url'],'status':p.stdout,'expected':row['status'],'passed':p.returncode==0 and p.stdout==row['status']}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:public=list(pool.map(check,baseline))
assert all(x['passed'] for x in public)
aclpath=ROOT/('acl-current-'+prefix+'.json')
acl=read(aclpath);assert acl['scanDate']==scan['completedAt'] and len(acl['rows'])==30
assert not acl['decisions'] and not any(x.get('status')=='unverified' for r in acl['rows'] for x in r['locations'])
source=read(ROOT/'public-source-verification.json');assert source['passed'] and len(source['rows'])==4
for row in source['rows']:
    offer=read(ROOT/(row['variant']+'-source-offer.json'));assert offer['sha256']==row['sha256'] and offer['published']
proof={'date':now.isoformat(),'passed':True,'scanDate':scan['completedAt'],'scanner':scan['scanner'],
    'databaseUpdatedAt':scan['database']['updatedAt'],'imagesScanned':len(scan['images']),
    'sourcesScanned':len(scan['sources']),'productionContainers':len(names),
    'raw':dict(collections.Counter(x['severity'] for x in queue['items'])),
    'unresolved':dict(collections.Counter(x['severity'] for x in pending)),
    'remainingHighAdvisories':dict(collections.Counter(x['id'] for x in urgent)),
    'opensslAndBookwormImagesReleased':31,'opensslAndBookwormContainersReleased':37,
    'additionalFontencImageReleased':1,'totalImagesReleased':32,'totalContainersReleased':38,
    'allProductionContainersRunning':True,'unhealthyContainers':0,'failedSystemdUnits':0,
    'deletedSslConsumers':0,'hostOpenSslPackages':hostpackages,'kernelBoundaryChecks':boundaries,'publicEntryChecks':public,
    'releaseReceipts':receipts,'freeDiskBytes':shutil.disk_usage(ROOT).free,
    'sourceDownloadsVerified':True,'aclAssessmentSha256':sha(aclpath),
    'runningKernel':os.uname().release,'runningKernelScanned':True,'kernelBootId':kernel['bootId'],
    'kernelCodeFullyPatched':False,'vmRebootPerformed':stage=='postboot','allHighFindingsFixed':False,
    'limits':(['19 high kernel fixes await reboot'] if stage=='preboot' else [])+['30 ACL caller records remain open','Eight remaining kernel matches have exposure mitigations, not code fixes','Physical Proxmox/Caddy OS not scanned','Public status checks are not complete application workflows','No full VM restore rehearsal']}
output.write_text(json.dumps(proof,indent=2)+'\n')
for name in ['security.json','security-queue.json','security-decisions.json']:
    target=ROOT/(prefix+'-'+name);assert not target.exists();shutil.copyfile(ROOT.parent/name,target)
print(json.dumps({k:proof[k] for k in ['passed','scanDate','raw','unresolved','totalImagesReleased','totalContainersReleased','productionContainers','allHighFindingsFixed']}))
