#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Test a PostgreSQL package layer, downgrade, upgrade again and restore a fresh dump."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import secrets
import tempfile

spec = importlib.util.spec_from_file_location("fixture", Path(__file__).with_name("check-startup.py"))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)


def rehearse(base, candidate, scratch):
    if scratch != scratch.resolve() or not scratch.is_relative_to('/var/tmp/codex'):
        raise ValueError('Use private disk-backed scratch')
    fixture.validate({'base': base, 'imageId': candidate})
    password = secrets.token_hex(24)
    env = dict(POSTGRES_USER='fixture', POSTGRES_PASSWORD=password, POSTGRES_DB='fixture',
               POSTGRES_INITDB_ARGS='--auth-host=scram-sha-256')
    stages = []
    dump_hash = None
    with tempfile.TemporaryDirectory(dir=scratch) as root:
        def folder(name):
            path = Path(root) / name
            path.mkdir(mode=0o700)
            os.chown(path, 70, 70)
            return path

        data = folder('cluster')
        for index, image in enumerate((base, candidate, base, candidate, candidate)):
            mounts = [(data if index < 4 else folder('restore'), '/var/lib/postgresql/data'),
                      (folder(f'run-{index}'), '/var/run/postgresql'), (folder(f'tmp-{index}'), '/tmp')]
            with fixture.container(image, 'none', '70:70', env, mounts, '384m') as db:
                fixture.ready(db, 'pg_isready', '-h', '127.0.0.1', '-U', 'fixture', '-d', 'fixture')
                local = ['-U', 'fixture', '-d', 'fixture']
                sql = ['exec', '-i', '-e', 'PGPASSWORD=' + password, db, 'psql',
                       '-h', '127.0.0.1', '-XAtq', '-v', 'ON_ERROR_STOP=1', *local]
                version = fixture.docker('exec', db, 'postgres', '-V').decode().strip()
                libs = fixture.docker('exec', db, 'cat', '/proc/1/maps')
                if not all(name in libs for name in (b'/libkrb5.so.', b'/libgssapi_krb5.so.')):
                    raise RuntimeError('Expected Kerberos and GSSAPI in the database process')
                if index == 0:
                    fixture.docker(*sql, data=("CREATE TABLE receipt (id int PRIMARY KEY, label text);"
                                               "INSERT INTO receipt VALUES (1,'Prueba ①');").encode())
                if index == 4:
                    fixture.docker(*sql, data=dump)
                result = fixture.docker(*sql, data=b"BEGIN; DELETE FROM receipt; ROLLBACK; SELECT * FROM receipt;")
                if result.strip() != '1|Prueba ①'.encode():
                    raise RuntimeError('Fixture content changed')
                digest = fixture.snapshot(db)
                if dump_hash and dump_hash != digest:
                    raise RuntimeError('Logical dump changed')
                dump_hash = digest
                if index == 3:
                    dump = fixture.docker('exec', db, 'pg_dump', *local, '--no-owner', '--no-privileges')
                fixture.docker('stop', '--time', '25', db)
                if fixture.inspect(db)['State']['ExitCode'] != 0:
                    raise RuntimeError('Unclean database stop')
                stages.append(dict(version=version, image=image, digest=digest))
    return stages


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('candidate')
    parser.add_argument('scratch', type=Path)
    args = parser.parse_args()
    print(json.dumps(rehearse(args.base, args.candidate, args.scratch)))
