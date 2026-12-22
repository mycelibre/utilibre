#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Rehearse Valkey RDB compatibility with fictional data, never a live store."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import tempfile

spec = importlib.util.spec_from_file_location("fixture", Path(__file__).with_name("check-startup.py"))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)

CHECK = """
set -eu
fixture_cli() { valkey-cli --raw "$@"; }
if test "$1" = 0; then
    test "$(fixture_cli dbsize)" = 0
    test "$(fixture_cli set sample 'Biblioteca · 例' EX 1800)" = OK
    test "$(fixture_cli rpush steps one two)" = 2
    test "$(fixture_cli hset workshop year 2026)" = 1
    test "$(fixture_cli -n 1 set independent ok)" = OK
else
    test "$(fixture_cli get last)" = "$(($1-1))"
fi
test "$(fixture_cli get sample)" = 'Biblioteca · 例'
test "$(fixture_cli ttl sample)" -gt 100
test "$(fixture_cli ttl sample)" -le 1800
test "$(fixture_cli lindex steps 1)" = two
test "$(fixture_cli hget workshop year)" = 2026
test "$(fixture_cli -n 1 get independent)" = ok
test "$(fixture_cli set last "$1")" = OK
test "$(fixture_cli dbsize)" = 4
test "$(fixture_cli save)" = OK
"""


def checksum(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 1024 ** 2:
        raise RuntimeError('Unexpected fixture snapshot')
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rehearse(base, candidate, scratch, user, memory):
    if scratch != scratch.resolve() or not scratch.is_relative_to('/var/tmp/codex'):
        raise ValueError('Use private disk-backed scratch')
    fixture.validate({'base': base, 'imageId': candidate})
    command = ('valkey-server', '--bind', '127.0.0.1', '--dir', '/data',
               '--dbfilename', 'fixture.rdb', '--maxmemory', memory,
               '--maxmemory-policy', 'allkeys-lru', '--save', '', '--appendonly', 'no')
    stages = []
    with tempfile.TemporaryDirectory(dir=scratch) as root:
        for i, image in enumerate((base, candidate, base, candidate)):
            path = Path(root) / str(i)
            path.mkdir(mode=0o700)
            snapshot = path / 'fixture.rdb'
            if i:
                shutil.copyfile(Path(root) / str(i - 1) / snapshot.name, snapshot)
                if checksum(snapshot) != stages[-1]['sha256']:
                    raise RuntimeError('Snapshot changed during transfer')
                os.chown(snapshot, *map(int, user.split(':')))
            os.chown(path, *map(int, user.split(':')))
            with fixture.container(image, 'none', user, {}, [(path, '/data')], '128m', command=command) as db:
                fixture.ready(db, 'valkey-cli', 'ping')
                fixture.docker('exec', db, 'sh', '-c', CHECK, 'fixture', str(i))
                fixture.docker('stop', '--timeout', '15', db)
                if fixture.inspect(db)['State']['ExitCode'] != 0:
                    raise RuntimeError('Unclean Valkey stop')
            stages.append(dict(image=image, sha256=checksum(snapshot)))
    return dict(user=user, maxmemory=memory, stages=stages)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('candidate')
    parser.add_argument('scratch', type=Path)
    parser.add_argument('--user', choices=['999:999', '999:1000'], required=True)
    parser.add_argument('--maxmemory', choices=['96mb', '128mb', '256mb'], required=True)
    args = parser.parse_args()
    print(json.dumps(rehearse(args.base, args.candidate, args.scratch, args.user, args.maxmemory)))
