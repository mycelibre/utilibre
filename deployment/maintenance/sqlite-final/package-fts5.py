# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Build a trial Debian package from verified private inputs. Never installs."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

PINS = {
    'bookworm': '924b84df0cc138b364b897e4088ad610a3fd782fab2d06f13c4230465e29f8a4',
    'trixie': 'fc0176a6e9dac0de617391de177c8b7433e84c6d591ace6071f02912a997706a',
    'debian': '7789bf0b2338b781de388d83d7c473f9386c9ef638af110b5c1b3d1debb36f00',
    'cli': 'bbb81010129e034dbc5a738aa4a6a000b266874eaf29d4a0e7a6700c997ead5e',
}


def run(*args):
    return subprocess.check_output(args, text=True, timeout=60).strip()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def describe(elf):
    dynamic = run('readelf', '-d', elf)
    versions = re.findall(r'GLIBC_([0-9.]+)', run('readelf', '-V', elf))
    assert 'BIND_NOW' in dynamic and 'GNU_RELRO' in run('readelf', '-lW', elf)
    return dict(needed=sorted(re.findall(r'\(NEEDED\).*?\[(.*?)\]', dynamic)),
                soname=re.findall(r'\(SONAME\).*?\[(.*?)\]', dynamic),
                glibc=max(tuple(map(int, v.split('.'))) for v in versions))


def symbols(elf):
    return {line.split()[-1] for line in run('nm', '-D', '--defined-only', elf).splitlines()}


def build(profile):
    prior = Path('/pins') / (profile + '.deb')
    assert digest(prior) == PINS[profile]
    root = Path('/work') / (profile + '-root')
    root.mkdir()
    run('dpkg-deb', '--raw-extract', prior, root)
    cli = profile == 'cli'
    package = 'sqlite3' if cli else 'libsqlite3-0'
    assert run('dpkg-deb', '-f', prior, 'Package') == package
    old = run('dpkg-deb', '-f', prior, 'Version')
    version = old + '+utilibre1' if profile == 'debian' else old.removesuffix('1') + '2'
    run('dpkg', '--compare-versions', version, 'gt', old)
    path = 'usr/bin/sqlite3' if cli else 'usr/lib/x86_64-linux-gnu/libsqlite3.so.3.54.1'
    elf = root / path
    assert elf.is_file() and not elf.is_symlink()
    original = digest(elf)
    linked = describe(elf)
    before = symbols(elf)
    native = Path('/build') / ('sqlite3' if cli else 'libsqlite3.so')
    shutil.copyfile(native, elf)
    run('strip', '--strip-unneeded', elf)
    assert linked == describe(elf) and digest(elf) != original
    if not cli:
        assert before == symbols(elf) and len(before) > 1400
        assert linked['soname'] == ['libsqlite3.so.0']
    control = root / 'DEBIAN/control'
    text = control.read_text()
    assert text.count('Version: ' + old + '\n') == 1
    text = text.replace('Version: ' + old + '\n', 'Version: ' + version + '\n')
    if cli:
        assert 'libsqlite3-0 (= ' + old + ')' in text
        text = text.replace('libsqlite3-0 (= ' + old + ')', 'libsqlite3-0 (= ' + version + ')')
    size = int(run('du', '-sk', '--exclude=DEBIAN', root).split()[0])
    control.write_text(re.sub(r'^Installed-Size: \d+$', f'Installed-Size: {size}', text, flags=re.M))
    sums = root / 'DEBIAN/md5sums'
    # dpkg's local file inventory has its own format. Archive pins use SHA-256.
    records = sums.read_text().splitlines()
    assert sum(line.endswith('  ' + path) for line in records) == 1
    line = run('md5sum', elf).split()[0] + '  ' + path
    sums.write_text(''.join((line if x.endswith('  ' + path) else x) + '\n' for x in records))
    target = Path('/work') / f'{package}_{version}_amd64.deb'
    run('dpkg-deb', '--root-owner-group', '--build', root, target)
    assert run('dpkg-deb', '-f', target, 'Version') == version
    return dict(profile=profile, version=version, archive=target.name, sha256=digest(target),
                originalVersion=old, originalPackage=PINS[profile], originalELF=original,
                elf=digest(elf), symbols=len(before), linkage=linked, deployPermission=False)


if __name__ == '__main__':
    if not __debug__ or os.getuid() == 0:
        sys.exit('Requires an isolated, unprivileged process with assertions')
    os.environ['SOURCE_DATE_EPOCH'] = '1797897600'
    print(json.dumps(build(sys.argv[1]), sort_keys=True))
