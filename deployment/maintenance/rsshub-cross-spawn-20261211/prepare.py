#!/usr/bin/env python3
"""Prepare the pinned cross-spawn overlay on RSSHub's CSS-patched lock."""
import base64
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.request import urlopen


recipe = Path(__file__).resolve().parent
pins = json.loads((recipe / 'pins.json').read_bytes())


def fetch(url, limit):
    with urlopen(url, timeout=30) as response:
        result = response.read(limit + 1)
    if len(result) > limit:
        raise ValueError(f'Unexpected file size from {url}')
    return result


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify_registry_signature(metadata, bundle, output):
    package = metadata['dist']
    sri = 'sha512-' + base64.b64encode(hashlib.sha512(bundle).digest()).decode()
    assert metadata['name'] == 'cross-spawn' and metadata['version'] == pins['vendorVersion']
    assert metadata['gitHead'] == pins['vendorGitHead']
    assert sri == package['integrity'] == pins['npmIntegrity']
    assert sha(bundle) == pins['vendorRegistryTarSHA256']
    signature, = [s for s in package['signatures'] if s['keyid'] == pins['npmSignatureKeyId']]
    url = 'https://registry.npmjs.org/-/npm/v1/keys'
    keys = json.loads(fetch(url, 100000))['keys']
    key, = [k for k in keys if k['keyid'] == signature['keyid']]
    assert key['keytype'] == 'ecdsa-sha2-nistp256'
    public = output / 'npm-signature-public.pem'
    public.write_bytes(subprocess.check_output(
        ('openssl', 'pkey', '-pubin', '-inform', 'DER'), input=base64.b64decode(key['key'])))
    signature_path = output / 'npm-signature.der'
    signature_path.write_bytes(base64.b64decode(signature['sig']))
    signed = f"cross-spawn@{metadata['version']}:{sri}".encode()
    subprocess.run(('openssl', 'dgst', '-sha256', '-verify', public, '-signature', signature_path),
                   input=signed, check=True)


def main():
    if len(sys.argv) != 3:
        raise SystemExit('Usage: prepare.py CSS_PATCHED_PNPM_LOCK NEW_DIRECTORY')
    lock, output = map(lambda value: Path(value).resolve(), sys.argv[1:])
    baseline = lock.read_bytes()
    assert sha(baseline) == pins['baselineLockSHA256']
    output.mkdir(mode=0o700)
    version = pins['vendorVersion']
    packument = json.loads(fetch(f'https://registry.npmjs.org/cross-spawn/{version}', 200000))
    bundle = fetch(f'https://registry.npmjs.org/cross-spawn/-/cross-spawn-{version}.tgz', 100000)
    verify_registry_signature(packument, bundle, output)
    context = output / 'context'
    context.mkdir()
    candidate = context / 'pnpm-lock.yaml'
    candidate.write_bytes(baseline)
    subprocess.run(('git', 'apply', '--whitespace=error', recipe / 'pnpm-lock.patch'),
                   cwd=context, check=True)
    assert sha(candidate.read_bytes()) == pins['candidateLockSHA256']
    archive = context / f'cross-spawn-{version}.tgz'
    archive.write_bytes(bundle)
    (context / 'SHA256SUMS').write_text(''.join(f'{sha(p.read_bytes())}  {p.name}\n'
                                              for p in (archive, candidate)))
    shutil.copyfile(recipe / 'Dockerfile', context / 'Dockerfile')


if __name__ == '__main__':
    main()
