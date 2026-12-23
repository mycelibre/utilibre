# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run as an ordinary user with local PostgreSQL binaries and private TMPDIR."""
import hashlib
import importlib.util
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import time

if os.geteuid() == 0 or not os.environ.get('TMPDIR'):
    raise SystemExit('Use an unprivileged private worker with a disk TMPDIR')
path = Path(__file__).resolve().parents[1] / 'scripts/recover.py'
spec = importlib.util.spec_from_file_location('fixture', path)
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
os.umask(0o077)
started = time.monotonic()
with tempfile.TemporaryDirectory(dir=os.environ['TMPDIR']) as d:
    root = Path(d).resolve()
    env = {k: os.environ[k] for k in ('PATH', 'LD_LIBRARY_PATH') if k in os.environ}
    env.update(PGHOST=str(root), PGUSER='postgres', HOME=str(root), TMPDIR=str(root),
               LC_ALL='C', PGDATABASE='postgres', PGCONNECT_TIMEOUT='3')
    os.environ['TMPDIR'] = str(root)

    def pg(*args, source=None):
        return subprocess.run(args, cwd=root, env=env, check=True, timeout=40,
                              stdin=source or subprocess.DEVNULL,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout.strip()

    app.pg = pg
    pg('initdb', '-U', 'postgres', '-D', 'db', '-A', 'trust', '--locale=C', '-E', 'UTF8')
    pg('pg_ctl', '-D', 'db', '-l', 'server.log', '-o', "-c listen_addresses='' -k . -c jit=off", '-w', 'start')
    try:
        # Put the socket in the private cluster and disallow TCP connections.
        env['PGHOST'] = str(root / 'db')
        app.sql('postgres', 'CREATE ROLE freshrss')
        pg('createdb', '-O', 'freshrss', 'seed')
        app.sql('seed', """SET ROLE freshrss;
          CREATE TABLE fixture_feed(id int primary key);
          CREATE TABLE fixture_entry(id int primary key, title text);
          CREATE TABLE fixture_category(id int primary key);
          INSERT INTO fixture_entry VALUES(1,'survives'),(2,'delete');
          CREATE TABLE permissions(id int primary key, permitted boolean);
          INSERT INTO permissions VALUES(3,true);""")
        snapshot = root / 'generation'
        dump = snapshot / 'postgres/freshrss.dump'
        archive = snapshot / 'files/freshrss-data.tar.gz'
        dump.parent.mkdir(parents=True)
        archive.parent.mkdir()
        pg('pg_dump', '-Fc', '-f', str(dump), 'seed')
        pg('dropdb', 'seed')
        tree = root / 'freshrss'
        (tree / 'extensions').mkdir(parents=True)
        (tree / 'data/users/fiction').mkdir(parents=True)
        for file in ('data/config.php', 'data/users/fiction/config.php'):
            (tree / file).write_text('<?php // fictional')
        with tarfile.open(archive, 'w:gz') as package:
            package.add(tree, arcname='freshrss')
        (snapshot / 'SHA256SUMS').write_text(''.join(
            hashlib.sha256(f.read_bytes()).hexdigest() + '  ' +
            str(f.relative_to(snapshot)) + '\n' for f in (archive, dump)))
        checked = []
        check = app.verify_db

        def verify(db):
            check(db)
            app.ensure(app.sql(db, 'select title from fixture_entry where id=1') == b'survives')
            app.sql(db, 'DELETE FROM fixture_entry WHERE id=2; UPDATE permissions SET permitted=false WHERE id=3')
            app.ensure(app.sql(db, 'SELECT count(*) FROM fixture_entry') == b'1')
            app.ensure(app.sql(db, 'SELECT permitted FROM permissions WHERE id=3') == b'f')
            checked.append(True)

        app.verify_db = verify
        app.recover(snapshot, True, False)
        app.ensure(checked == [True])
        try:
            check('postgres')
        except ValueError:
            pass
        else:
            raise RuntimeError('Empty schema accepted')
        app.ensure(app.sql('postgres', "SELECT count(*) FROM pg_database WHERE datname LIKE 'freshrss_stage_%'") == b'0')
        print('Paired rehearsal, control and reconciliation passed in %.2fs' % (time.monotonic()-started))
    finally:
        pg('pg_ctl', '-D', 'db', '-m', 'fast', '-w', 'stop')
