"""Install the authenticated vendor release into the two Rallly runtime locations."""
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile


VERSION = '7.1.1'


def install(app, inputs):
    metadata = json.loads((inputs / f'cross-spawn-{VERSION}.json').read_bytes())
    with (inputs / f'cross-spawn-{VERSION}.tgz').open('rb') as stream:
        assert 'sha512-' + base64.b64encode(hashlib.file_digest(stream, 'sha512').digest()).decode() == metadata['dist']['integrity']
    subprocess.run(
        ['openssl', 'dgst', '-sha256', '-verify', str(inputs / 'npm-key.pem'),
         '-signature', str(inputs / 'npm-signature')],
        input=f'cross-spawn@{VERSION}:{metadata["dist"]["integrity"]}'.encode(),
        check=True, stdout=subprocess.DEVNULL,
    )
    targets = [app / 'node_modules/cross-spawn', *list((app / 'node_modules/.pnpm').glob(
        'next@16.4.6_*/node_modules/next/dist/compiled/cross-spawn'))]
    assert len(targets) == 2 and all(target.is_dir() and not target.is_symlink() for target in targets)
    with tempfile.TemporaryDirectory(dir=app.parent) as tmp:
        with tarfile.open(inputs / f'cross-spawn-{VERSION}.tgz') as tar:
            tar.extractall(tmp, filter='data')
        vendor = Path(tmp) / 'package'
        package = json.loads((vendor / 'package.json').read_bytes())
        assert package['name'] == 'cross-spawn' and package['version'] == VERSION
        previous = json.loads((targets[0] / 'package.json').read_bytes())
        assert previous['version'] in {'7.0.6', VERSION}
        assert previous['dependencies'] == package['dependencies']
        for target in targets:
            ownership = target.stat()
            shutil.rmtree(target)
            shutil.copytree(vendor, target)
            for entry in [target, *target.rglob('*')]:
                os.chown(entry, ownership.st_uid, ownership.st_gid)
    return [str(path.relative_to(app)) for path in targets]


if __name__ == '__main__':
    install(Path(sys.argv[1]), Path(sys.argv[2]))
