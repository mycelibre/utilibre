# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Read only locale deployment facts. Never write decisions or run application code."""
import hashlib
import json
from pathlib import Path
import os
import re
import stat
import subprocess
import sys

# LC_CTYPE files confirmed by locale -a and locale charmap in isolated images.
UTF8 = {
    '1257597210f43630e7c8a745ae95127e96b93a43515ac5163cab459ddc1664b3',
    '59015993b1b671273461ef1167d7a9ad76dc090d521c91102e962217ed6b6dba',
    'e4b5576b19e40be5923b0eb864750d35944404bb0a92aa68d1a9b96110c52120',
}


def require(ok):
    if not ok:
        raise ValueError('Locale precondition failed')


def catalogue(root):
    # Reject alternate data paths, archives, symlinks and unrecognised locales.
    for path in ('usr', 'usr/lib', 'usr/share', 'usr/share/i18n', 'usr/share/i18n/charmaps',
                 'usr/lib/locale', 'usr/lib/locale/C.utf8'):
        require(not (root / path).is_symlink())
    for name in ('CP1255', 'CP1258', 'CP1255.gz', 'CP1258.gz'):
        require(not os.path.lexists(root / 'usr/share/i18n/charmaps' / name))
    directory = root / 'usr/lib/locale'
    if not os.path.lexists(directory):
        return 'builtin'
    names = sorted(p.name for p in directory.iterdir())
    if not names:
        return 'builtin'
    require(names == ['C.utf8'])
    file = directory / 'C.utf8/LC_CTYPE'
    info = file.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_size < 512 * 1024 and info.st_uid == 0)
    require(not info.st_mode & 0o022)
    digest = hashlib.sha256(file.read_bytes()).hexdigest()
    require(digest in UTF8)
    return digest


def check_environment(entries):
    for entry in entries:
        name, _, value = entry.partition(b'=')
        if name in (b'LOCPATH', b'GCONV_PATH', b'I18NPATH', b'LOCALE_ARCHIVE'):
            require(not value)
        if name in (b'LANG', b'LC_CTYPE', b'LC_ALL') and value:
            require(re.fullmatch(rb'(?:C|POSIX|[a-z]{2}_[A-Z]{2}\.UTF-?8|C\.UTF-?8)', value, re.I))


def docker(*args):
    return subprocess.check_output(['docker', *args], stderr=subprocess.DEVNULL,
                                   text=True, timeout=10)


def check_mount(destination):
    path = Path(destination)
    require(path.is_absolute() and '..' not in path.parts)
    # App data and docker-init mounts sit under /usr too. Only reject
    # overrides of libc, its modules, the locale database or locale sources.
    for protected in ('/usr/lib', '/usr/share/i18n', '/lib', '/lib64'):
        require(not path.is_relative_to(protected) and not Path(protected).is_relative_to(path))


def configuration(obj):
    host, state = obj['HostConfig'], obj['State']
    require(state['Running'] and not state['Paused'] and state['Pid'] > 1)
    require(host['ReadonlyRootfs'] and not host['Privileged'] and not host['PidMode'])
    require('SYS_ADMIN' not in (host['CapAdd'] or []) and 'ALL' not in (host['CapAdd'] or []))
    for destination in [m['Destination'] for m in obj['Mounts']] + list(host.get('Tmpfs') or {}):
        check_mount(destination)
    check_environment(v.encode() for v in obj['Config']['Env'] or [])
    return obj['Id'], obj['Image'], state['StartedAt'], state['Pid']


def measure(obj):
    cid, image, started, init = configuration(obj)
    root = Path('/proc', str(init), 'root')
    namespace = os.readlink(root.parent / 'ns/pid')
    require(namespace != os.readlink('/proc/1/ns/pid'))
    root_mounts = 0
    for line in (root.parent / 'mountinfo').read_bytes().splitlines():
        fields = line.split()
        if fields[4] == b'/':
            require(b'ro' in fields[5].split(b','))
            root_mounts += 1
        else:
            check_mount(os.fsdecode(fields[4]))
    require(root_mounts == 1)
    known = catalogue(root)
    pids = {int(s) for s in docker('top', cid, '-eo', 'pid').splitlines()[1:]}
    require(init in pids and len(pids) <= 512)
    for pid in pids:
        path = Path('/proc', str(pid))
        require(os.readlink(path / 'ns/pid') == namespace)
        require((path / 'root').samefile(root))
        check_environment((path / 'environ').read_bytes().split(b'\0'))
        for line in (path / 'maps').read_bytes().splitlines():
            if b'LC_CTYPE' in line or b'locale-archive' in line:
                require(known != 'builtin' and line.endswith(b' /usr/lib/locale/C.utf8/LC_CTYPE'))
        require(os.readlink(path / 'ns/pid') == namespace)
    return dict(container=cid, image=image, started=started, ctype=known)


def inspect(roles):
    return {o['Name'][1:]: o for o in json.loads(docker('inspect', '--type=container', *roles))}


def observe(roles):
    require(0 < len(roles) <= 128 and all(re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9_.-]*', r) for r in roles))
    before = inspect(roles)
    result = {}
    for role, obj in before.items():
        try:
            result[role] = measure(obj)
        except (ValueError, KeyError, OSError, subprocess.SubprocessError):
            continue
    after = inspect(roles)
    return {role: row for role, row in result.items()
            if configuration(before[role]) == configuration(after[role])}


if __name__ == '__main__':
    print(json.dumps(observe(json.load(sys.stdin)), sort_keys=True))
