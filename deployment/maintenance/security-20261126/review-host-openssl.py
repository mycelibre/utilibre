"""Propose nine exact source-repair reviews only after host activation checks."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import subprocess

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
output=ROOT/'host-openssl/backport-review.json';assert not output.exists()
subprocess.run(['python3',str(HERE/'release-host-openssl.py'),'verify'],check=True)
release=read(ROOT/'host-openssl/release.json')
assert release['status']=='passed' and release['oldHostLibraryConsumers']==0
assert read(ROOT/'host-openssl/restart-services.json')['status']=='passed'
source=ROOT/'openssl-normal/openssl-build';built=read(source/'built.json')
inputs=read(HERE/'host-openssl-inputs.json')
assert sha(source/'built.json')==inputs['sourceBuildSha256']
assert release['preparedSha256']==sha(ROOT/'host-openssl/prepared.json')
assert read(ROOT/'host-openssl/prepared.json')['sourceBuildSha256']==inputs['sourceBuildSha256']
assert built['passed'] and built['network']=='none'
assert sha(source/'build.log')==built['artifacts']['build.log']
assert 'Files=347, Tests=4932,' in (source/'build.log').read_text() and 'Result: PASS' in (source/'build.log').read_text()
patches={p['advisory']:p for p in built['patches']};assert len(patches)==9
assert built['patches']==read(HERE/'openssl-normal-inputs.json')['patches']
queue=read(ROOT.parent/'security-queue.json');scan=read(ROOT.parent/'security.json')
assert queue['status']=='current' and scan['status']=='checked' and queue['scanDate']==scan['completedAt']
now=dt.datetime.now(dt.timezone.utc);assert dt.timedelta(0)<=now-dt.datetime.fromisoformat(scan['completedAt'].replace('Z','+00:00'))<dt.timedelta(days=1)
decisions=[]
for item in queue['items']:
    if (item['scope']!='host-os' or item['artifact']!='host-dpkg' or item['type']!='debian' or
        item['package'] not in inputs['packages'] or item['installed']!=built['candidateVersion'] or
        item['id'] not in patches or item['status']!='needs-review'):continue
    assert not item['containers']
    reason=(f"Installed host {item['package']} {item['installed']} matches the pinned native build carrying upstream {item['id']} repair {patches[item['id']]['commit']}. "
        f"All 4932 upstream tests, native crypto checks, SSH configuration and exact host package/file/symlink gates passed; source build SHA256 {sha(source/'built.json')}. "
        'The confirmed maintenance-window service restarts activated the new libraries; a fresh process-map check found zero deleted predecessor SSL/crypto consumers. No VM reboot is claimed. '
        f"Host release SHA256 {sha(ROOT/'host-openssl/release.json')}. Corresponding source published. Seven-day expiry; raw finding retained and unrelated advisories remain open.")
    decisions.append({'key':item['key'],'status':'mitigated','reason':reason,'expiresAt':(now+dt.timedelta(days=7)).isoformat()})
assert decisions
output.write_text(json.dumps({'schemaVersion':1,'scanDate':scan['completedAt'],'decisions':decisions,
    'releaseSha256':sha(ROOT/'host-openssl/release.json'),'applied':False},indent=2)+'\n')
print('Prepared '+str(len(decisions))+' exact activated host OpenSSL source-repair reviews')
