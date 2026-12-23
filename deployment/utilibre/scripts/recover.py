# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Trusted native archives only. Keep the application stopped after cutover."""
import hashlib
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile


def ensure(ok):
    if not ok:
        raise ValueError('recovery prerequisite failed')


def checked_files(snapshot, combined):
    allowed = {'files/freshrss-data.tar.gz', 'files/configuration.tar.gz',
               'postgres/freshrss.dump'}
    seen = set()
    for line in (snapshot / 'SHA256SUMS').read_text().splitlines():
        digest, name = line.split('  ', 1)
        ensure(name in allowed and name not in seen)
        with (snapshot / name).open('rb') as source:
            ensure(hashlib.file_digest(source, 'sha256').hexdigest() == digest)
        seen.add(name)
    ensure('files/freshrss-data.tar.gz' in seen)
    if combined:
        ensure('postgres/freshrss.dump' in seen)


def verify_tree(root):
    data = root / 'data'
    ensure((root / 'extensions').is_dir())
    ensure((data / 'users').is_dir())
    files = [data / 'config.php', *sorted((data / 'users').glob('*/config.php'))]
    ensure(len(files) >= 2)
    for path in files:
        with path.open('rb') as src:
            ensure(src.read(128).lstrip().startswith(b'<?php'))


def stage_files(archive, directory):
    names = set()
    total = 0
    with tarfile.open(archive, 'r:gz') as package:
        for member in package:
            parts = member.name.rstrip('/').split('/')
            ensure(parts[0] == 'freshrss' and not {'', '.', '..'}.intersection(parts))
            ensure(member.name not in names and (member.isfile() or member.isdir()))
            ensure(not member.mode & 0o6000)
            names.add(member.name)
            total += member.size
    ensure(total > 0 and shutil.disk_usage(directory).free > total + 64 * 1024**2)
    subprocess.run(['tar', '--no-acls', '--numeric-owner', '-C', directory,
                    '-xzf', archive], check=True, stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL)
    verify_tree(directory / 'freshrss')


def compose(*args, source=None):
    return subprocess.run(['docker', 'compose', *args], check=True,
                          stdin=source or subprocess.DEVNULL, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, timeout=1800).stdout.strip()


def pg(*args, source=None):
    return compose('exec', '-T', 'postgres', *args, source=source)


def sql(db, query):
    return pg('psql', '-X', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1',
              '-Atqc', query)


def verify_db(db):
    # FreshRSS creates per-user tables. Require at least one matching set and
    # the expected owning role, even when the feed list is empty.
    result = sql(db, """SELECT pg_get_userbyid(datdba)='freshrss' AND EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tableowner='freshrss'
      AND tablename ~ '_(feed|entry|category)$'
      GROUP BY regexp_replace(tablename,'_(feed|entry|category)$','')
      HAVING count(distinct tablename)=3)
      FROM pg_database WHERE datname=current_database()""")
    ensure(result == b't')


def rename_db(old, new):
    ensure(all(re.fullmatch('[a-z0-9_]+', x) for x in (old, new)))
    sql('postgres', f'ALTER DATABASE "{old}" RENAME TO "{new}"')


def cutover(data, stage, candidate, suffix, rename=rename_db, check=verify_db):
    live = data / 'freshrss'
    previous = data / ('freshrss_pre_' + suffix)
    old_db = 'freshrss_pre_' + suffix
    incoming = stage / 'freshrss'
    ensure(live.is_dir() and not live.is_symlink() and not os.path.lexists(previous))
    undo = []
    try:
        for fn, a, b in [(rename, 'freshrss', old_db), (rename, candidate, 'freshrss'),
                         (Path.rename, live, previous), (Path.rename, incoming, live)]:
            fn(a, b)
            undo.append((fn, b, a))
        verify_tree(live)
        check('freshrss')
    except BaseException:
        failed = False
        for undo_fn, src, dest in reversed(undo):
            try:
                undo_fn(src, dest)
            except Exception:
                failed = True
        if failed:
            raise RuntimeError('manual rollback required') from None
        raise


def recover(snapshot, combined, live):
    checked_files(snapshot, combined)
    root = Path.cwd()
    data = root / 'data'
    suffix = secrets.token_hex(8)
    db = 'freshrss_stage_' + suffix
    base = data if live else Path(os.environ.get('TMPDIR', '/var/tmp/codex'))
    stage = Path(tempfile.mkdtemp(prefix='.restore-', dir=base))
    cleanup = True
    created = False
    try:
        stage_files(snapshot / 'files/freshrss-data.tar.gz', stage)
        if not combined:
            return
        pg('createdb', '-U', 'postgres', '-O', 'freshrss', db)
        created = True
        with (snapshot / 'postgres/freshrss.dump').open('rb') as dump:
            pg('pg_restore', '--exit-on-error', '-U', 'postgres', '--no-owner',
               '--role=freshrss', '-d', db, source=dump)
        verify_db(db)
        checked_files(snapshot, True)
        if live:
            # From here retain all rollback assets on failure, even if a
            # connection is lost before we can tell whether a rename succeeded.
            cleanup = False
            compose('stop', 'freshrss')
            ensure(not compose('ps', '--status', 'running', '-q', 'freshrss'))
            cutover(data, stage, db, suffix)
            stage.rmdir()
            print('Staged pair installed. Keep access closed until reconciliation.')
    finally:
        if cleanup:
            shutil.rmtree(stage)
            if created:
                pg('dropdb', '-U', 'postgres', '--if-exists', db)


if __name__ == '__main__':
    os.umask(0o077)
    os.environ.pop('TAR_OPTIONS', None)
    try:
        if len(sys.argv) == 4 and sys.argv[1] == '--stage':
            stage_files(Path(sys.argv[2]), Path(sys.argv[3]))
        else:
            ensure(len(sys.argv) == 4 and sys.argv[2] in ('freshrss', 'freshrss-files'))
            live = sys.argv[3] == '--live'
            ensure(sys.argv[3] == '--rehearsal' or
                   (live and sys.stdin.isatty() and sys.argv[2] == 'freshrss' and
                    input('Type RESTORE freshrss with traffic and jobs isolated: ') ==
                    'RESTORE freshrss'))
            recover(Path(sys.argv[1]), sys.argv[2] == 'freshrss', live)
    except Exception:
        sys.exit('Recovery failed. Keep access closed and inspect both components.')
