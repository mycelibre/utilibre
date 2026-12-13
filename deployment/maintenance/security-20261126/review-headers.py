"""Exact SimpleLogin header-package review; no host-kernel exemption."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import subprocess

os.umask(0o077)
ROOT = Path('/var/lib/utilibre-maintenance')
OUT = ROOT / 'security-20261126/headers'
IMAGE = 'sha256:f723e9d31834dd325c21f1016de4d91b0ca797692ee83dad32be6686041a3985'
ROLES = ['utilibre-simplelogin-jobs-1', 'utilibre-simplelogin-smtp-1', 'utilibre-simplelogin-web-1']
read = lambda p: json.loads(Path(p).read_text())
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()

scan, queue = [read(ROOT / name) for name in ('security.json', 'security-queue.json')]
assert scan['status'] == 'checked' and queue['status'] == 'current'
assert scan['completedAt'] == queue['scanDate']
now = dt.datetime.now(dt.timezone.utc)
assert dt.timedelta(0) <= now - dt.datetime.fromisoformat(scan['completedAt'].replace('Z', '+00:00')) < dt.timedelta(days=1)
rows = [r for r in queue['items'] if r['status'] == 'needs-review'
        and r['severity'] in ('CRITICAL', 'HIGH') and r['package'] == 'linux-libc-dev'
        and r['scope'] == 'runtime-image' and r['artifact'] == IMAGE]
assert len(rows) == 61 and sum(r['severity'] == 'CRITICAL' for r in rows) == 8
assert all(r['artifact'] == IMAGE and r['scope'] == 'runtime-image'
           and r['type'] == 'ubuntu' and r['installed'] == '5.15.0-203.213'
           and sorted(r['containers']) == ROLES for r in rows)
assert not OUT.exists(), 'Preserve prior evidence'
checks = []
for role in ROLES:
    fmt = '{"image":{{json .Image}},"running":{{json .State.Running}},"pid":{{json .State.Pid}}}'
    info = json.loads(subprocess.check_output(['docker', 'inspect', '--format', fmt, role], text=True, timeout=15))
    assert info['image'] == IMAGE and info['running']
    root = Path('/proc') / str(info['pid']) / 'root'
    files = list((root / 'var/lib/dpkg/info').glob('linux-libc-dev*.list'))
    assert len(files) == 1
    names = files[0].read_text().splitlines()
    assert len(names) > 500 and len(names) == len(set(names))
    headers = []
    for name in names:
        assert name.startswith('/') and '..' not in Path(name).parts
        path = root / name.lstrip('/')
        if not path.exists():
            assert name.startswith('/usr/share/doc/linux-libc-dev/')
            continue
        if path.is_dir():
            continue
        assert not path.is_symlink() and path.is_file()
        assert name.startswith(('/usr/include/', '/usr/share/doc/linux-libc-dev/'))
        if name.startswith('/usr/include/'):
            assert name.endswith('.h') and path.read_bytes()[:4] != b'\x7fELF'
            headers.append({'path': name, 'sha256': sha(path)})
    assert len(headers) > 500
    checks.append({'role': role, 'image': IMAGE, 'packageListSha256': sha(files[0]),
                   'headers': headers, 'executableKernelPayload': False})
OUT.mkdir(mode=0o700)
proof = OUT / 'runtime.json'
proof.write_text(json.dumps({'date': now.isoformat(), 'scanDate': scan['completedAt'],
    'checks': checks, 'hostKernelReviewed': False, 'productionChanged': False}, indent=2)+'\n')
reason = ('Exact Ubuntu linux-libc-dev 5.15.0-203.213 contains only userspace headers and documentation, '
          'not executable Linux kernel code. Every listed package file and header hash was checked in all '
          'three current SimpleLogin roles; no kernel binary exists in this package. Host kernel findings '
          'are a separate boundary and are not covered. Proof: security-20261126/headers/runtime.json '
          f'SHA256 {sha(proof)}. Reassess on image/package/role changes or seven-day expiry. '
          'https://packages.ubuntu.com/jammy/linux-libc-dev')
batch = {'schemaVersion': 1, 'scanDate': scan['completedAt'], 'decisions': [
    {'key': row['key'], 'status': 'not-affected', 'reason': reason,
     'expiresAt': (now + dt.timedelta(days=7)).isoformat()} for row in rows]}
(OUT / 'review.json').write_text(json.dumps(batch, indent=2)+'\n')
print('Prepared 61 exact header-package reviews; host kernel unaffected by this review')
