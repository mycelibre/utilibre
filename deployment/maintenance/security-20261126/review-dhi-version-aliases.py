"""Review two already-fixed advisories still attributed to stale DHI labels."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tarfile

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
source=ROOT/'openssl-dhi/openssl-build'
built=read(source/'built.json');pins=read(HERE/'openssl-dhi-inputs.json')
assert built['passed'] and built['sourceVersion']==pins['sourceVersion']=='3.5.9-1~deb13u1+dhi0'
archive=source/'openssl_3.5.9.orig.tar.gz'
assert sha(archive)==next(p['sha256'] for p in pins['sourceFiles'] if p['file']==archive.name)
assert built['patches']==pins['patches'] and {p['advisory'] for p in built['patches']}=={'CVE-2026-107494'}
with tarfile.open(archive) as t:
    changes=t.extractfile('openssl-3.5.9/CHANGES.md').read().decode()
for cve in ['CVE-2026-14456','CVE-2026-84782']:assert cve in changes
assert 'Files=347, Tests=4932,' in (source/'build.log').read_text() and 'Result: PASS' in (source/'build.log').read_text()
live=read(ROOT/'patched-runtime-review-checkpoint.json')
queue=read(ROOT.parent/'security-queue.json');scan=read(ROOT.parent/'security.json')
assert queue['scanDate']==scan['completedAt']==live['scanDate'] and scan['status']=='checked'
now=dt.datetime.now(dt.timezone.utc);assert now-dt.datetime.fromisoformat(scan['completedAt'].replace('Z','+00:00'))<dt.timedelta(days=1)
decisions=[]
for key in ['expanded-penpot-frontend','expanded-penpot-exporter']:
    subprocess.run(['python3',str(HERE/'approve-runtime.py'),'verify','dhi',key],check=True)
    p=next(p for p in live['proofs'] if p['key']==key)
    assert p['sourceBuildSha256']==sha(source/'built.json')
    for role in p['roles']:
        c=json.loads(subprocess.check_output(['docker','inspect','--format','{"image":{{json .Image}},"pid":{{json .State.Pid}},"running":{{json .State.Running}}}',role]))
        assert c['running'] and c['image']==p['imageId']
        for f in p['liveElfPayload']:assert sha(Path('/proc')/str(c['pid'])/'root'/f['path'])==f['sha256']
    for item in queue['items']:
        if item['status']!='needs-review' or item['artifact']!=p['imageId'] or item['id'] not in ['CVE-2026-14456','CVE-2026-84782']:continue
        assert item['scope']=='runtime-image' and item['package'] in ['libssl3t64','openssl','openssl-provider-legacy']
        reason=(f"The live OpenSSL ELF payload matches the pinned rebuild of authenticated DHI source 3.5.9-1~deb13u1+dhi0. Upstream 3.5.9 already includes {item['id']}; the original source archive and CHANGES.md were checked by hash. Only the subsequent exact CVE-2026-107494 patch was added. All 4932 upstream tests and native image/release gates passed. Old 3.5.6/3.5.7 scanner labels remain inherited status.d metadata, not a second loaded library. "
            f"Fresh live byte checks match patched-runtime-review-checkpoint.json SHA256 {sha(ROOT/'patched-runtime-review-checkpoint.json')}. Upstream reference: https://openssl-library.org/news/openssl-3.5-notes/. Seven-day exact-image review; raw records retained.")
        decisions.append({'key':item['key'],'status':'mitigated','reason':reason,'expiresAt':(now+dt.timedelta(days=7)).isoformat()})
assert len(decisions)==9
output=ROOT/'dhi-version-alias-review.json';assert not output.exists()
output.write_text(json.dumps({'schemaVersion':1,'scanDate':scan['completedAt'],'decisions':decisions},indent=2)+'\n')
print('Nine old-version metadata matches verified against fixed live OpenSSL 3.5.9 payloads')
