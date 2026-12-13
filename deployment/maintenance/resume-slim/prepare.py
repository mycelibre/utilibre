"""Prepare the offline build context from pinned upstream inputs."""
import base64
import hashlib
import json
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tarfile
import tempfile
import urllib.request


recipe = Path(__file__).resolve().parent
work = Path(sys.argv[1]).resolve()
context = work / 'context'
inputs = work / 'inputs'
root, review = context / 'root', context / 'review'
base = (work / 'base-ref').read_text().strip()
app_id = 'sha256:c5a97af7b29420b36410a0d904a345fcf5cf9f9f008dad242103e3adb8d60656'


def run(*args, **kwargs):
    return sp.check_output(args, **kwargs)


def hash_file(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def link(path, target):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_symlink():
        assert path.readlink() == Path(target)
    else:
        path.symlink_to(target)


sig = json.loads((work / 'evidence/cosign.json').read_text())
assert any(s['critical']['image']['docker-manifest-digest'] == base.split('@')[1]
           and s['optional']['Subject'] == 'keyless@distroless.iam.gserviceaccount.com' for s in sig)
assert run('docker', 'image', 'inspect', '-f', '{{.Id}}', 'utilibre-signed-resume:20261207-2ab3cbbe84cd').decode().strip() == app_id
packages = {}
selected = {
    'dash': ['usr/bin/dash', 'usr/share/doc/dash/copyright'],
    'coreutils': ['usr/bin/env', 'usr/share/doc/coreutils/copyright'],
}
for name, keep in selected.items():
    deb, = inputs.glob(name + '_*.deb')
    version = run('dpkg-deb', '-f', deb, 'Version').decode().strip()
    metadata = run('apt-cache', 'show', name + '=' + version).decode().splitlines()
    assert 'SHA256: ' + hash_file(deb) in metadata
    with tempfile.TemporaryDirectory(dir=work) as temp:
        extracted = Path(temp)
        run('dpkg-deb', '-R', deb, extracted)
        for item in keep:
            (root / item).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(extracted / item, root / item)
        control = (extracted / 'DEBIAN/control').read_bytes()
        write(root / 'var/lib/dpkg/status.d' / name, control)
        checksums = (extracted / 'DEBIAN/md5sums').read_text().splitlines()
        write(root / 'var/lib/dpkg/status.d' / (name + '.md5sums'),
              ''.join(line + '\n' for line in checksums if line.split(maxsplit=1)[1] in keep).encode())
    packages[name] = {'version': version, 'sha256': hash_file(deb), 'includedFiles': keep}
link(root / 'usr/bin/sh', 'dash')
for name, dest in {
    'node': '/nodejs/bin/node', 'nodejs': 'node',
    'yarn': '/opt/yarn-v1.22.22/bin/yarn', 'yarnpkg': '/opt/yarn-v1.22.22/bin/yarnpkg',
    'corepack': '../lib/node_modules/corepack/dist/corepack.js',
}.items():
    link(root / 'usr/local/bin' / name, dest)
for name, user in {'passwd': 'node:x:1000:1000::/home/node:/bin/sh', 'group': 'node:x:1000:'}.items():
    previous = run('docker', 'run', '--rm', '--network', 'none', '--read-only', base, '-e',
                   f'process.stdout.write(require("fs").readFileSync("/etc/{name}"))')
    assert b':1000:' not in previous
    write(root / 'etc' / name, previous.rstrip(b'\n') + b'\n' + user.encode() + b'\n')

previous = json.loads((inputs / 'cross-spawn-7.0.6.json').read_bytes())
metadata = json.loads((inputs / 'cross-spawn-7.1.1.json').read_bytes())
assert previous['dependencies'] == metadata['dependencies']
archive = inputs / 'cross-spawn-7.1.1.tgz'
dist = metadata['dist']
integrity = 'sha512-' + base64.b64encode(hashlib.sha512(archive.read_bytes()).digest()).decode()
assert integrity == dist['integrity']
with urllib.request.urlopen('https://registry.npmjs.org/-/npm/v1/keys', timeout=20) as response:
    keys = json.load(response)['keys']
key, sig = next((key, sig) for key in keys for sig in dist['signatures'] if key['keyid'] == sig['keyid'])
write(inputs / 'npm-key.pem', ('-----BEGIN PUBLIC KEY-----\n' + key['key'] + '\n-----END PUBLIC KEY-----\n').encode())
write(inputs / 'npm-signature', base64.b64decode(sig['sig']))
run('openssl', 'dgst', '-sha256', '-verify', inputs / 'npm-key.pem', '-signature', inputs / 'npm-signature',
    input=f'cross-spawn@7.1.1:{integrity}'.encode())
with tempfile.TemporaryDirectory(dir=work) as temp, tarfile.open(archive) as tar:
    assert all(m.name.startswith('package/') and (m.isfile() or m.isdir()) for m in tar)
    tar.extractall(temp, filter='data')
    shutil.copytree(Path(temp) / 'package', review / 'cross-spawn', dirs_exist_ok=True)
proof = {'integrity': integrity, 'previousIntegrity': previous['dist']['integrity'],
         'sha256': hash_file(archive), 'registryKey': key['keyid']}
write(review / 'npm.json', json.dumps(proof, indent=2).encode())
shutil.copyfile(recipe / 'Dockerfile', context / 'Dockerfile')
shutil.copyfile(recipe / 'update-cross-spawn.cjs', review / 'update-cross-spawn.cjs')
write(work / 'evidence/provenance.json', json.dumps({'distroless': base, 'application': app_id, 'packages': packages,
      'vendorNpm': proof, 'cosignSha256': hash_file(work / 'evidence/cosign.json')}, indent=2).encode())
