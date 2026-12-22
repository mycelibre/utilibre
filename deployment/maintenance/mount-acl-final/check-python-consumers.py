# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Ordinary ACL round trips in disposable Python application containers.

Feed to python -IB - in a networkless, read-only container. Mount a fresh
empty writable directory at /trial for its configured, unprivileged user.
This tests compatibility only. Legacy API use needs independent review.
"""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import stat
import struct
import subprocess
import tempfile


PROVIDERS = {
    '2.3.2-2+b1': '3c03774961231d8485a4dba36ec359a95939a84719799c58cd26173e44bbde90',
    '2.4.0-1': 'f8bae3fdb384de06c68660b7b67e7b76d23692a38a31b8da115178a921e3d18e',
}


def require(value, message):
    if not value:
        raise ValueError(message)


def named_acl(uid):
    entries = [(1, 7, 0xffffffff), (2, 5, uid), (4, 5, 0xffffffff),
               (16, 5, 0xffffffff), (32, 0, 0xffffffff)]
    return struct.pack('<I', 2) + b''.join(struct.pack('<HHI', *e) for e in entries)


def metadata(path):
    s = path.stat()
    attrs = {a: os.getxattr(path, a) for a in os.listxattr(path) if a.startswith('system.posix_acl_')}
    return stat.S_IMODE(s.st_mode), s.st_uid, s.st_gid, attrs


def run(*args):
    return subprocess.check_output(args, timeout=20)


def check(directory):
    directory = Path(directory)
    require(os.geteuid() in (10001, 1000, 4002), 'Unexpected application user')
    version = run('dpkg-query', '-W', '-f=${Version}', 'libacl1').decode()
    require(version in PROVIDERS, 'Unreviewed version')
    library = ctypes.CDLL('libacl.so.1')
    providers = {line.split()[-1] for line in Path('/proc/self/maps').read_text().splitlines()
                 if '/libacl.so.' in line}
    require(len(providers) == 1, 'Expected one mapped provider')
    provider = Path(providers.pop())
    digest = hashlib.sha256(provider.read_bytes()).hexdigest()
    require(digest == PROVIDERS[version], 'Unexpected provider bytes')
    source = directory / 'source'
    source.mkdir()
    sample = source / 'example'
    sample.write_bytes(b'Fictional application backup\n')
    for path in (source, sample):
        os.setxattr(path, 'system.posix_acl_access', named_acl(1338))
    os.setxattr(source, 'system.posix_acl_default', named_acl(1339))
    archive = directory / 'fixture.tar'
    restored = directory / 'restored'
    restored.mkdir()
    run('tar', '--acls', '-cf', archive, '-C', directory, 'source')
    run('tar', '--acls', '-xpf', archive, '-C', restored)
    for path in (source, sample):
        other = restored / path.relative_to(directory)
        require(metadata(path) == metadata(other), 'Archive lost ACL, ownership or mode')
    require(sample.read_bytes() == (restored / 'source/example').read_bytes(), 'Archive lost content')
    copy = directory / 'copy'
    run('cp', '--preserve=all', sample, copy)
    require(sample.read_bytes() == copy.read_bytes() and metadata(sample) == metadata(copy),
            'Copy changed data or metadata')
    if version == '2.4.0-1':
        # Verify the descriptor API independently of the unmodified tar and cp.
        library.perm_copy_fd.argtypes = [ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p,
                                         ctypes.c_int, ctypes.c_void_p]
        library.perm_copy_fd.restype = ctypes.c_int
        target = directory / 'permissions'
        with sample.open('rb') as src, target.open('xb') as dst:
            require(library.perm_copy_fd(os.fsencode(sample), src.fileno(), os.fsencode(target),
                                         dst.fileno(), None) == 0, 'Descriptor copy failed')
        require(metadata(sample) == metadata(target), 'Descriptor copy lost file ACL')
    return {'version': version, 'provider': digest, 'uid': os.geteuid(), 'archive': True,
            'copy': True, 'descriptorCopy': version == '2.4.0-1', 'releaseApproval': False}


if __name__ == '__main__':
    require(set(os.listdir('/sys/class/net')) == {'lo'}, 'Expected isolated loopback only')
    with tempfile.TemporaryDirectory(dir='/trial') as trial:
        print(json.dumps(check(trial)))
