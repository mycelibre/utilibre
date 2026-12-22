# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Read-only deployment evidence for the reviewed amd64 SQLite library.

No HTTP, database connections, container exec, updates or ledger writes.
Run after verifying the paired assessments and the immutable package separately.
"""

import argparse
from email.parser import Parser
from hashlib import file_digest
import json
import os
from pathlib import Path
import stat
import subprocess


APPLICATIONS = {
    'utilibre-family-chess-app-1': 'ee274a6151a127a49738a40c44908d1bc7c7341bdde4dc500622f66b60543df0',
    'utilibre-beaverhabits-app-1': 'ee432b4a06f82a40339b5db2cbf93f8bdf9dbd84a4a9946b2b97dcfb81f39acf',
    'utilibre-trip-app-1': '72e1421b9a44d9f4d0646945df24a4a6cf2464088a4f16e1bc2c165dce3707ee',
    'utilibre-pack-forms-app-1': 'bf4c496a45d14a3db94c2b22b60a0829a53e5f4b6506643b2a7ade6959eb65b7',
}
READERS = {
    'utilibre-13ft-app-1': '46045620f3bffcfb5410e9e47fa7fa726958729bdd9ff43096406dcda86e9bde',
    'utilibre-unfurl-app-1': 'ca7946697b2093fa8975e6c0a343a1d9ab380c0e360b69d254a183f888c0f1ba',
    'utilibre-priviblur-priviblur-1': '95b434135fffc1a92b1ccfdb83c343b6efe854b9d8f29d6389ee2031af1978ce',
    'utilibre-expanded-breezewiki-1': '4d0e5bbfb773d79db42eef189511f25b80aa8b10ea5323abe1322e8b6c974829',
}
IMAGES = APPLICATIONS | READERS
VERSION = '3.54.1-2+utilibre1'
PROVIDER = Path('/usr/lib/x86_64-linux-gnu/libsqlite3.so.3.54.1')
SHA256 = 'cad63acc104175d19b48743a3c0d1749081484d577a889b43a4d54ac7b961ff7'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_package(status):
    rows = [Parser().parsestr(block) for block in status.split('\n\n')
            if block.startswith('Package: libsqlite3-0\n')]
    require(len(rows) == 1, 'Expected one native SQLite package')
    expected = {'Status': 'install ok installed', 'Architecture': 'amd64', 'Version': VERSION}
    for key, value in expected.items():
        require(rows[0].get_all(key) == [value], 'Package mismatch in ' + key)


def mapped(lines, device, inode):
    """Match both device and inode. A deleted provider can have the correct path."""
    found = False
    for line in lines:
        if 'libsqlite3.so' not in line:
            continue
        fields = line.split(maxsplit=5)
        require(len(fields) == 6 and fields[5].strip() == str(PROVIDER), 'Unexpected SQLite mapping')
        major, minor = fields[3].split(':')
        require((os.makedev(int(major, 16), int(minor, 16)), int(fields[4])) == (device, inode),
                'Mapped SQLite provider differs from the installed file')
        found = True
    return found


def docker(*args):
    return subprocess.check_output(['docker', *args], text=True, timeout=30, stderr=subprocess.PIPE)


def snapshot(name):
    [x] = json.loads(docker('inspect', '--type=container', name))
    require(x['Name'] == '/' + name and x['Image'] == 'sha256:' + IMAGES[name], 'Unexpected image')
    require(x['State']['Status'] == 'running' and x['State']['Pid'] > 0
            and x['HostConfig']['ReadonlyRootfs'], 'Expected running read-only container')
    for mount in x['Mounts']:
        dest = Path(mount['Destination'])
        require(dest.is_absolute() and all(dest != p and dest not in p.parents for p in
                [PROVIDER, PROVIDER.with_name('libsqlite3.so.0'), Path('/var/lib/dpkg/status')]),
                'Mounted package override')
    pids = sorted(int(pid) for pid in docker('top', name, '-eo', 'pid').splitlines()[1:])
    require(x['State']['Pid'] in pids and min(pids) > 0, 'Unstable process inventory')
    return x['Id'], x['State']['Pid'], pids


def mapping_status(name, loaded):
    # Forms uses PostgreSQL. Readers can run without opening a SQLite database.
    # Every mapping found must still pass the device and inode checks above.
    require(name in IMAGES and loaded >= 0, 'Unknown role or invalid mapping count')
    if name in APPLICATIONS and name != 'utilibre-pack-forms-app-1':
        require(loaded > 0, 'Expected a loaded provider in this SQLite service')
    return 'mapped' if loaded else 'installed-only'


def inspect(name):
    before = snapshot(name)
    container, leader, pids = before
    proc = Path('/proc', str(leader))
    root = proc / 'root'
    verify_package((root / 'var/lib/dpkg/status').read_text())
    path = root / PROVIDER.relative_to('/')
    require(os.readlink(path.with_name('libsqlite3.so.0')) == PROVIDER.name, 'Unexpected SONAME link')
    with open(path, 'rb', opener=lambda p, f: os.open(p, f | os.O_NOFOLLOW | os.O_NONBLOCK)) as binary:
        info = os.fstat(binary.fileno())
        require(stat.S_ISREG(info.st_mode) and file_digest(binary, 'sha256').hexdigest() == SHA256,
                'Unexpected SQLite binary')
        loaded = 0
        for pid in pids:
            target = Path('/proc', str(pid))
            require((proc / 'ns/mnt').samefile(target / 'ns/mnt'), 'Unexpected mount namespace')
            with (target / 'maps').open(encoding='utf-8', errors='replace') as lines:
                loaded += mapped(lines, info.st_dev, info.st_ino)
        require(os.path.samestat(info, path.stat()) and before == snapshot(name), 'Runtime changed')
    status = mapping_status(name, loaded)
    row = dict(name=name, container=container, image='sha256:' + IMAGES[name], package=VERSION,
               provider=SHA256, processes=len(pids), mappedProcesses=loaded)
    if name in READERS:
        row['observation'] = status
    return row


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--readers', action='store_true', help='Check all four reader image pins')
    group.add_argument('--reader', choices=READERS, help='Check one reader after its upgrade')
    args = parser.parse_args()
    selection = READERS if args.readers else APPLICATIONS
    if args.reader:
        selection = [args.reader]
    print(json.dumps([inspect(name) for name in selection], indent=2))
