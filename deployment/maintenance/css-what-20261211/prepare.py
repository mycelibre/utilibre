#!/usr/bin/env python3
"""Prepare hash-verified Docker build contexts for this css-what update."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
from urllib.request import urlopen


recipe = Path(__file__).resolve().parent
pins = json.loads((recipe / 'pins.json').read_bytes())


def fetch(url, limit):
    with urlopen(url, timeout=30) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f'Unexpected file size from {url}')
    return data


def download_packages(target, offline=None):
    for version, record in pins['upstream'].items():
        archive = target / f'css-what-{version}.tgz'
        if offline is None:
            data = fetch(record['url'], 1_000_000)
        else:
            with (offline / archive.name).open('rb') as stream:
                data = stream.read(1_000_001)
        integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
        if (len(data) > 1_000_000 or hashlib.sha256(data).hexdigest() != record['sha256']
                or integrity != record['integrity']):
            raise ValueError(f'Unexpected package bytes for {archive.name}')
        archive.write_bytes(data)
        with tarfile.open(archive) as source:
            source.extractall(target / version, filter='data')


def make_legacy(target, source, node, compiler):
    target.mkdir()
    subprocess.run((node, recipe / 'build-legacy.mjs', source / '6.2.2/package',
                    source / '8.1.0/package', target, compiler), check=True)
    expected = pins['legacy']
    if json.loads((target / 'implementation.json').read_bytes()) != expected:
        raise ValueError('Compiled legacy output does not match the reviewed implementation')
    for name, key in (('BASE-SHA256SUMS', 'baselineSHA256'),
                      ('CANDIDATE-SHA256SUMS', 'patchedSHA256')):
        root = source / '6.2.2/package/lib' if key == 'baselineSHA256' else target
        for path, row in expected['compiled'].items():
            if hashlib.sha256((root / path).read_bytes()).hexdigest() != row[key]:
                raise ValueError(f'Unexpected {key} for {path}')
        (target / name).write_text(''.join(f"{row[key]}  {path}\n"
            for path, row in sorted(expected['compiled'].items())))
    shutil.copyfile(recipe / 'Dockerfile.legacy', target / 'Dockerfile')
    shutil.copyfile(recipe / 'Dockerfile.wishlist', target / 'Dockerfile.wishlist')
    shutil.copyfile(recipe / 'apply-legacy.mjs', target / 'apply-legacy.mjs')


def make_rsshub(target, source):
    target.mkdir()
    data = fetch('https://raw.githubusercontent.com/DIYgod/RSSHub/'
                 + pins['rsshubRevision'] + '/pnpm-lock.yaml', 2_000_000)
    if hashlib.sha256(data).hexdigest() != pins['rsshubLockSHA256']:
        raise ValueError('RSSHub lock mismatch')
    (target / 'pnpm-lock.yaml').write_bytes(data)
    subprocess.run(('git', 'apply', '--whitespace=error', recipe / 'rsshub-pnpm-lock.patch'),
                   cwd=target, check=True)
    shutil.copyfile(source / 'css-what-8.1.0.tgz', target / 'css-what-8.1.0.tgz')
    (target / 'SHA256SUMS').write_text(''.join(
        f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n'
        for path in sorted(target.iterdir())))
    shutil.copyfile(recipe / 'Dockerfile.rsshub-8', target / 'Dockerfile')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--node', default='node')
    parser.add_argument('--offline-legacy', type=Path, metavar='ARCHIVES',
                        help='Use only cached npm archives and skip the separate RSSHub 8.x context')
    parser.add_argument('--compiler', type=Path, required=True,
                        help='Path to TypeScript 6.0.3 lib/typescript.js')
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(mode=0o700)
    source = output / 'registry'
    source.mkdir()
    download_packages(source, args.offline_legacy)
    make_legacy(output / 'legacy', source, args.node, args.compiler.resolve())
    if args.offline_legacy is None:
        make_rsshub(output / 'rsshub-8', source)


if __name__ == '__main__':
    main()
