"""Run the required native backup inventory serially. Expiry is separate."""
import fcntl
import subprocess
import sys
from pathlib import Path

NODE = '/root/.nvm/versions/node/v24.22.3/bin/node'
REQUIRED = {
    'original-community': 'community/scheduled-backup.mjs',
    'opengist': 'community/opengist-backup.py',
    'linkding': 'community/linkding-backup.py',
    'vikunja': 'community/vikunja-backup.py',
    'bytestash': 'community/bytestash-backup.py',
    'gathio': 'calendar/gathio-backup.py',
    'razzia': 'razzia/backup.py',
}


def dispatch(root, lockfile, run=subprocess.run):
    failures = []
    with lockfile.open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        for service, relative in REQUIRED.items():
            script = root / relative
            try:
                if not script.is_file() or script.resolve() != script:
                    raise OSError('Missing required helper')
                executable = NODE if script.suffix == '.mjs' else sys.executable
                if run([executable, str(script)], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL).returncode:
                    raise OSError('Helper failed')
            except OSError:
                print('Failed required producer ' + service, file=sys.stderr, flush=True)
                failures.append(service)
    if failures:
        raise SystemExit('Backup failed for ' + ', '.join(failures))


if __name__ == '__main__':
    dispatch(Path(__file__).resolve().parents[1], Path('/run/lock/utilibre-community-backup.lock'))
