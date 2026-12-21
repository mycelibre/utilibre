#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Combine the two exact Candlr source inputs and check the staged filesystem inventory."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import tarfile

HERE = Path(__file__).resolve().parent
BASE = '39998c3adf553df7f0a03df5e1b711efbe3d81de35fd1bf46685678968cdada0'
FRONTEND = '264f03cc24bff22839db100ab516b0fe47dce2c55640cac75f1f42d4c64eaaf1'
NOTICE = b"""Candlr staging source, December 21, 2026

This tree uses the backend from Utilibre's 2.4.0-p1 archive and the maintained
frontend identified in integration/frontend.commit. The frontend is already
patched. Its package-lock.json is the authoritative dependency manifest.
Use integration/BUILD.md, section Candlr image replay, for the Node toolchain
and isolated frontend build. The older utilibre-integration/ build notes and
overlays are historical inputs only. Do not reapply them to this tree.

For the Debian package layer use integration/shadow/prepare.py and its
spec.json with the Vite frontend manifest ending 131659. Build the prepared
context with integration/Dockerfile.debian-runtime-refresh, BASE_IMAGE set to
the verified frontend image and RUNTIME_USER set to 1000:1000. Keep network
and pulls off. This bundle contains no configuration for a live deployment.
"""


def source_files(path, expected):
    # Both archives are small. Read the verified bytes once, without extracting.
    if path.stat().st_size > 4 * 1024**2:
        raise ValueError('Oversized source archive')
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError('Unrecognized source archive')
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for member in archive:
            if member.isdir():
                continue
            name = member.name.removeprefix('./')
            if (not member.isfile() or name in files or
                    any(part in ('', '.', '..') for part in name.split('/'))):
                raise ValueError('Unexpected source entry')
            files[name] = (archive.extractfile(member).read(), bool(member.mode & 0o111))
    return files


def assemble(base, frontend, inventory):
    files = {k: v for k, v in source_files(base, BASE).items() if not k.startswith('frontend/')}
    for name, entry in source_files(frontend, FRONTEND).items():
        if name == 'LICENSE.md' and entry[0] == files[name][0]:
            continue
        if name in files or not name.startswith(('frontend/', 'integration/')):
            raise ValueError('Unexpected supplement entry')
        files[name] = entry
    paths = {name for name in files if name.startswith(('backend/app/', 'backend/alembic/', 'backend/scripts/'))}
    paths.update(('supervisord.conf', 'backend/alembic.ini', 'backend/requirements.txt',
                  'frontend/package.json', 'frontend/package-lock.json'))
    actual = {name: hashlib.sha256(files[name][0]).hexdigest() for name in paths}
    if len(actual) != 57 or actual != inventory:
        raise ValueError('Staged application file set or content mismatch')
    if files['frontend/package-lock.json'][0] != (HERE / 'security-package-lock.json').read_bytes():
        raise ValueError('Reviewed frontend lock changed')
    for path in ('spec.json', 'prepare.py', 'verify_image.py'):
        files['integration/shadow/' + path] = (
            (HERE.parent / 'maintenance/shadow-20261216' / path).read_bytes(), False)
    installer = 'Dockerfile.debian-runtime-refresh'
    dockerfile = (HERE.parent / 'maintenance' / installer).read_bytes()
    spec = json.loads(files['integration/shadow/spec.json'][0])
    if hashlib.sha256(dockerfile).hexdigest() != spec['installerSha256']['debian-runtime-refresh']:
        raise ValueError('Installer hash mismatch')
    files['integration/' + installer] = (dockerfile, False)
    files['UTILIBRE-BUILD.txt'] = (NOTICE, False)
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('base', 'frontend', 'inventory', 'output'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    files = assemble(args.base, args.frontend, json.loads(args.inventory.read_bytes()))
    with args.output.open('xb') as raw, gzip.GzipFile(filename='', mode='wb', fileobj=raw, mtime=0) as stream:
        with tarfile.open(fileobj=stream, mode='w|') as archive:
            for name, (payload, executable) in sorted(files.items()):
                entry = tarfile.TarInfo(name)
                entry.mode = 0o755 if executable else 0o644
                entry.size = len(payload)
                archive.addfile(entry, io.BytesIO(payload))
    print(json.dumps({'files': len(files), 'sha256': hashlib.sha256(args.output.read_bytes()).hexdigest()}))


if __name__ == '__main__':
    main()
