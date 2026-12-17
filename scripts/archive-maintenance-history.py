#!/usr/bin/env python3
"""Archive superseded maintenance reports. All original files stay in place."""
from datetime import datetime, timezone
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import tempfile
import time

ROOT = Path('/var/lib/utilibre-maintenance')
HISTORY = Path('/opt/utilibre/reports/disk-headroom-20261009/archive')
WRAPPER = Path(__file__).resolve().parents[1] / 'deployment/storagebox/restic.sh'
# Only past assessment inputs. No recursion through an application workspace,
# private credentials, active reports, backups, sources or rollback material.
DATED = re.compile(r'security-(decisions|queue)\.pre-rescan-(20\d{6})[a-z]?\.json')
LIMIT = 256 * 1024**2
AGE = 14 * 86400
TAG = 'maintenance-offload'


def identity(path, owner):
    st = path.lstat()
    if (not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or st.st_uid != owner
            or st.st_mode & 0o022 or path.resolve() != path or not 0 < st.st_size <= LIMIT):
        raise ValueError('Unsafe or oversized historical report')
    return (st.st_dev, st.st_ino, st.st_ctime_ns, st.st_mtime_ns, st.st_size,
            st.st_mode, st.st_uid, st.st_gid)


def fingerprint(path, owner):
    before = identity(path, owner)
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW), 'rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    if identity(path, owner) != before:
        raise ValueError('Report changed while reading')
    return before, digest


def select(root, history, now, owner):
    selected, total = {}, 0
    for path in sorted(root.glob('security-*.pre-rescan-*.json')):
        match = DATED.fullmatch(path.name)
        if not match:
            continue
        day = datetime.strptime(match[2], '%Y%m%d').replace(tzinfo=timezone.utc)
        attrs = identity(path, owner)
        if max(day.timestamp(), attrs[3] / 1e9) > now - AGE:
            continue
        current = root / ('security-' + match[1] + '.json')
        if not current.is_file() or current.is_symlink() or current.stat().st_mtime_ns <= attrs[3]:
            continue
        marker = history / (path.name + '.receipt')
        if marker.exists():
            receipt = json.loads(marker.read_text())
            if (not re.fullmatch('[a-f0-9]{64}', receipt['snapshot'])
                    or fingerprint(path, owner)[1] != receipt['sha256']):
                raise ValueError('Previously archived file or receipt changed')
            continue
        if total + attrs[4] > LIMIT or len(selected) == 16:
            break
        selected[path] = fingerprint(path, owner)
        total += attrs[4]
    return selected


def restic(args, scratch):
    # The existing wrapper enforces transfer caps, encryption and the shared
    # Storage Box lock. No retention/forget/prune command runs in this job.
    with tempfile.TemporaryFile(dir=scratch) as out:
        subprocess.run(['sh', str(WRAPPER), *args], stdout=out, check=True,
                       stderr=subprocess.DEVNULL, timeout=360,
                       env={**os.environ, 'TMPDIR': str(scratch)})
        out.seek(0)
        data = out.read(65537)
        if len(data) > 65536:
            raise ValueError('Unexpected Restic output')
        return data


def archive(selected, history, scratch, owner, run=restic):
    if not selected:
        return
    if shutil.disk_usage(scratch).free < 8 * 1024**3 + LIMIT:
        raise ValueError('Insufficient space for isolated restore')
    paths = scratch / 'files'
    paths.write_text(''.join(str(p) + '\n' for p in selected))
    output = run(['backup', '--json', '--quiet', '--host', 'utilibre-vm', '--tag',
                  TAG, '--files-from-verbatim', str(paths)], scratch)
    summary = json.loads(output.splitlines()[-1])
    snapshot = summary.get('snapshot_id', '')
    if (summary.get('message_type') != 'summary' or not re.fullmatch('[a-f0-9]{64}', snapshot)
            or summary.get('total_files_processed') != len(selected)):
        raise ValueError('Incomplete maintenance backup')
    target = scratch / 'verify'
    target.mkdir(mode=0o700)
    run(['restore', snapshot, '--target', str(target), '--quiet', '--verify'], scratch)
    for path, (attrs, sha) in selected.items():
        restored, copy_sha = fingerprint(target / path.relative_to('/'), owner)
        if (restored[3:] != attrs[3:] or sha != copy_sha or
                fingerprint(path, owner) != (attrs, sha)):
            raise ValueError('Restored report or original changed')
    history.mkdir(exist_ok=True, mode=0o700, parents=True)
    for path, (attrs, sha) in selected.items():
        with (history / (path.name + '.receipt')).open('x') as out:
            json.dump(dict(snapshot=snapshot, sha256=sha, bytes=attrs[4],
                           verifiedAt=datetime.now(timezone.utc).isoformat()), out)
            out.flush()
            os.fsync(out.fileno())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    os.umask(0o077)
    if os.getuid() != 0 or ROOT.resolve() != ROOT or not ROOT.is_dir():
        raise SystemExit('Requires the VM maintenance directory and root access')
    selected = select(ROOT, HISTORY, time.time(), 0)
    if selected and args.apply:
        base = Path('/var/tmp/codex')
        base.mkdir(mode=0o700, exist_ok=True)
        if base.resolve() != base or base.stat().st_uid or base.stat().st_mode & 0o022:
            raise ValueError('Unsafe scratch location')
        stamp = datetime.now(timezone.utc).strftime('%Y%m%d')
        with tempfile.TemporaryDirectory(dir=base, prefix='history-' + stamp + '-') as folder:
            archive(selected, HISTORY, Path(folder), 0)
    print(json.dumps(dict(apply=args.apply, reports=len(selected),
                          bytes=sum(v[0][4] for v in selected.values()), removed=0)))


if __name__ == '__main__':
    main()
