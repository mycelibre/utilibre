# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run as an ordinary user with local PostgreSQL binaries and private TMPDIR."""
import hashlib
import importlib.util
import os
import subprocess
import tarfile
import tempfile
import time
from pathlib import Path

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
                              capture_output=True).stdout.strip()

    app.pg = pg
    pg('initdb', '-U', 'postgres', '-D', 'db', '-A', 'trust', '--locale=C', '-E', 'UTF8')
    pg('pg_ctl', '-D', 'db', '-l', 'server.log', '-o', "-c listen_addresses='' -k . -c jit=off", '-w', 'start')
    try:
        # Put the socket in the private cluster and disallow TCP connections.
        env['PGHOST'] = str(root / 'db')
        app.sql('postgres', 'CREATE ROLE freshrss')
        pg('createdb', '-O', 'freshrss', 'seed')
        app.sql('seed', """SET ROLE freshrss;
          CREATE TABLE freshrss_fiction_feed(id int primary key, url text);
          CREATE TABLE freshrss_fiction_entrytmp(id int);
          CREATE TABLE freshrss_fiction_tag(id int, name text);
          CREATE TABLE freshrss_fiction_entrytag(id_tag int, id_entry int);
          INSERT INTO freshrss_fiction_feed VALUES (5,'https://example.invalid/rss');
          INSERT INTO freshrss_fiction_tag VALUES (7,'control');
          INSERT INTO freshrss_fiction_entrytag VALUES (7,1);
          CREATE TABLE freshrss_fiction_entry(id int primary key, title text, id_feed int default 5);
          CREATE TABLE freshrss_fiction_category(id int primary key);
          INSERT INTO freshrss_fiction_entry VALUES(1,'survives'),(2,'delete');
          CREATE TABLE permissions(id int primary key, permitted boolean);
          INSERT INTO permissions VALUES(3,true);""")
        # A second valid FreshRSS account needs quoted PostgreSQL identifiers.
        other = 'reader-test@dept.example'
        for suffix in ('feed', 'entrytmp', 'tag', 'entrytag', 'entry', 'category'):
            app.sql('seed', f'SET ROLE freshrss; CREATE TABLE "freshrss_{other}_{suffix}" '
                            f'(LIKE freshrss_fiction_{suffix} INCLUDING ALL)')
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
        (tree / 'data/config.php').write_text("<?php return array('db'=>array('type'=>'pgsql','base'=>'freshrss','user'=>'freshrss','prefix'=>'freshrss_'),'default_user'=>'fiction');")
        (tree / 'data/users/fiction/config.php').write_text("<?php return array('enabled'=>true,'language'=>'en');")
        second = tree / 'data/users' / other
        second.mkdir()
        (second / 'config.php').write_bytes((tree / 'data/users/fiction/config.php').read_bytes())
        with tarfile.open(archive, 'w:gz') as package:
            package.add(tree, arcname='freshrss')
        (snapshot / 'SHA256SUMS').write_text(''.join(
            hashlib.sha256(f.read_bytes()).hexdigest() + '  ' +
            str(f.relative_to(snapshot)) + '\n' for f in (archive, dump)))
        checked = []
        check = app.verify_db

        def verify(db, users):
            app.ensure(users == ['fiction', other])
            check(db, users)
            try:
                check(db, ['unrelated'])
            except ValueError:
                pass
            else:
                raise RuntimeError('Unrelated user accepted')
            app.ensure(app.sql(db, '''SELECT t.name FROM freshrss_fiction_entry e
              JOIN freshrss_fiction_entrytag a ON e.id=a.id_entry
              JOIN freshrss_fiction_tag t ON t.id=a.id_tag WHERE e.id=1''') == b'control')
            app.ensure(app.sql(db, 'select title from freshrss_fiction_entry where id=1') == b'survives')
            app.sql(db, 'DELETE FROM freshrss_fiction_entry WHERE id=2; UPDATE permissions SET permitted=false WHERE id=3')
            app.ensure(app.sql(db, 'SELECT count(*) FROM freshrss_fiction_entry') == b'1')
            app.ensure(app.sql(db, 'SELECT permitted FROM permissions WHERE id=3') == b'f')
            checked.append(True)

        app.verify_db = verify
        app.recover(snapshot, True, False)
        app.ensure(checked == [True])
        try:
            check('postgres', ['fiction'])
        except ValueError:
            pass
        else:
            raise RuntimeError('Empty schema accepted')
        app.ensure(app.sql('postgres', "SELECT count(*) FROM pg_database WHERE datname LIKE 'freshrss_stage_%'") == b'0')
        print('Paired rehearsal, control and reconciliation passed in %.2fs' % (time.monotonic()-started))
    finally:
        pg('pg_ctl', '-D', 'db', '-m', 'fast', '-w', 'stop')
