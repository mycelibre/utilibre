# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Prepare the reviewed CryptPad dependency in a new, offline staging directory."""

import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import shutil
import tarfile


LOCKS = {
    'package-lock.json': (
        '2942b70cebb3a9d61225d465fdf3974dd67c9e9a7ec2287a5ac7457fd8d5a442',
        '734590b0502f7217ba25cf4a4313c5d4c9d1dbd7717f662abb224f32f32e8fb5',
    ),
    'node_modules/.package-lock.json': (
        'beba4a50759276b4d199d3ed7cfaf0ecf7bad1695f83b7c49977489b0cd3735e',
        'b6392320b844390c98d49b28a0bd94569e64ee735bad144220ee8f0bceba664b',
    ),
}
ARCHIVE = 'c6584c324e8b1e5d0403c6c16ee2b25dd61567c13f0449a58820350c21cd71bf'
URL = 'https://registry.npmjs.org/semver/-/semver-7.8.6.tgz'


def verified(path, digest):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 1024 * 1024:
        raise ValueError(f'Expected a small regular file at {path}')
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'Unexpected input at {path}')
    return data


def update_lock(data, integrity):
    lock = json.loads(data)
    semver = lock['packages']['node_modules/semver']
    if lock['lockfileVersion'] != 3 or semver['version'] != '7.8.5':
        raise ValueError('Unexpected npm lock or semver version')
    semver.update(version='7.8.6', integrity=integrity, resolved=URL)
    return (json.dumps(lock, ensure_ascii=False, indent=2) + '\n').encode()


def unpack(data, root):
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for item in archive:
            path = Path(item.name)
            if not item.isfile() or path.parts[:1] != ('package',) or '..' in path.parts:
                raise ValueError('Unexpected npm archive member')
            output = root / path.relative_to('package')
            output.parent.mkdir(parents=True, exist_ok=True)
            with output.open('xb') as dest:
                shutil.copyfileobj(archive.extractfile(item), dest)
            output.chmod(0o755 if output == root / 'bin/semver.js' else 0o644)
    package = json.loads((root / 'package.json').read_bytes())
    if (package['name'], package['version']) != ('semver', '7.8.6'):
        raise ValueError('Unexpected package identity')
    if not (root / 'LICENSE').is_file() or not (root / 'bin/semver.js').is_file():
        raise ValueError('Missing license or command')


def prepare(source, archive, output):
    if output.resolve().is_relative_to(source.resolve()):
        raise ValueError('Staging directory must be outside the source tree')
    data = verified(archive, ARCHIVE)
    integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    locks = {}
    for name, (before, after) in LOCKS.items():
        locks[name] = update_lock(verified(source / name, before), integrity)
        if hashlib.sha256(locks[name]).hexdigest() != after:
            raise ValueError(f'Unexpected output for {name}')
    output.mkdir(mode=0o700)
    try:
        unpack(data, output / 'node_modules/semver')
        for name, content in locks.items():
            (output / name).write_bytes(content)
            (output / name).chmod(0o644)
    except BaseException:
        shutil.rmtree(output)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ('source', 'archive', 'output'):
        parser.add_argument(argument, type=Path)
    opts = parser.parse_args()
    prepare(opts.source, opts.archive, opts.output)
