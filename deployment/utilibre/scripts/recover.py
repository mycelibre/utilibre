# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Trusted native archives only. Keep the application stopped after cutover."""
import hashlib
import os
import re
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path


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


def literal_config(path):
    # FreshRSS writes PHP var_export arrays. Parse a narrow data grammar,
    # never include, evaluate or execute the archived file.
    ensure(not path.is_symlink() and path.is_file() and path.stat().st_size <= 1024**2)
    src = path.read_text(encoding='utf-8').strip()
    match = re.match(r'<\?php\s+return\s+', src)
    ensure(match)
    pos = match.end()

    def take(pattern):
        nonlocal pos
        token = re.compile(pattern + r'\s*').match(src, pos)
        if token:
            pos = token.end()
        return token

    def read(depth=0):
        ensure(depth < 32)
        if take(r'array\s*\('):
            result = {}
            while not take(r'\)'):
                key = read(depth + 1)
                ensure(type(key) in (str, int) and key not in result and take('=>'))
                result[key] = read(depth + 1)
                if not take(','):
                    ensure(take(r'\)'))
                    break
            return result
        token = take(r"'((?:[^'\\]|\\[\\'])*)'")
        if token:
            return re.sub(r"\\([\\'])", r'\1', token[1])
        token = take(r'(true|false|NULL|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)')
        ensure(token)
        value = token[1]
        if value in ('true', 'false', 'NULL'):
            return {'true': True, 'false': False, 'NULL': None}[value]
        return int(value) if re.fullmatch(r'-?\d+', value) else float(value)

    result = read()
    ensure(take(';') and pos == len(src) and isinstance(result, dict) and result)
    return result


def valid_username(name):
    # FreshRSS userController::USERNAME_PATTERN. A lone "_" is reserved.
    return isinstance(name, str) and re.fullmatch(
        r'(?:[0-9a-zA-Z_][0-9a-zA-Z_.@-]{1,38}|[0-9a-zA-Z])', name) is not None


def verify_tree(root):
    data = root / 'data'
    for folder in (root, root / 'extensions', data, data / 'users'):
        ensure(folder.is_dir() and not folder.is_symlink())
    config = literal_config(data / 'config.php')
    db = config.get('db')
    ensure(isinstance(db, dict) and db.get('type') == 'pgsql' and
           db.get('base') == db.get('user') == 'freshrss' and db.get('prefix') == 'freshrss_')
    users = []
    for user in sorted((data / 'users').iterdir()):
        ensure(not user.is_symlink())
        if not user.is_dir() or user.name == '_':
            continue
        ensure(valid_username(user.name))
        settings = literal_config(user / 'config.php')
        ensure(isinstance(settings.get('enabled'), bool) and
               isinstance(settings.get('language'), str) and settings['language'])
        users.append(user.name)
    ensure(config.get('default_user') in users)
    return users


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
    return verify_tree(directory / 'freshrss')


def compose(*args, source=None):
    return subprocess.run(['docker', 'compose', *args], check=True,
                          stdin=source or subprocess.DEVNULL, capture_output=True, timeout=1800).stdout.strip()


def pg(*args, source=None):
    return compose('exec', '-T', 'postgres', *args, source=source)


def sql(db, query):
    return pg('psql', '-X', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1',
              '-Atqc', query)


def verify_db(db, users):
    ensure(users and all(valid_username(u) for u in users))
    ensure(sql(db, "SELECT pg_get_userbyid(datdba)='freshrss' FROM pg_database "
                   "WHERE datname=current_database()") == b't')
    # FreshRSS ModelPdo concatenates db.prefix + username + "_".
    suffixes = ('feed', 'entry', 'category', 'tag', 'entrytag', 'entrytmp')
    expected = {f'freshrss_{u}_{s}|freshrss' for u in users for s in suffixes}
    actual = sql(db, """SELECT tablename || '|' || tableowner FROM pg_tables
      WHERE schemaname='public' AND tablename ~ '^freshrss_.*_(feed|entry|category|tag|entrytag|entrytmp)$'""")
    ensure(set(actual.decode().splitlines()) == expected)
    for user in users:
        p = 'freshrss_' + user + '_'
        sql(db, f'''SET ROLE freshrss;
            SELECT f.url, e.title, t.name FROM public."{p}feed" f
            JOIN public."{p}entry" e ON f.id=e.id_feed
            LEFT JOIN public."{p}entrytag" a ON e.id=a.id_entry
            LEFT JOIN public."{p}tag" t ON a.id_tag=t.id LIMIT 1''')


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
        check('freshrss', verify_tree(live))
    except BaseException:
        failed = False
        for undo_fn, src, dest in reversed(undo):
            try:
                undo_fn(src, dest)
            except Exception:  # noqa: BLE001 - attempt every independent rollback step
                failed = True
        if failed:
            raise RuntimeError('manual rollback required') from None
        raise


def authorize_pair(identity):
    # The offline native reader is a separate operator drill. Do not load
    # archived PHP here or issue a receipt on the strength of SQL alone.
    ensure(sys.stdin.isatty())
    ensure(input('After a successful isolated native feed, article and tag read, '
                 'enter the independently checked manifest SHA-256: ').strip() == identity)


def recover(snapshot, combined, live):
    ensure(combined or not live)
    manifest = snapshot / 'SHA256SUMS'
    identity = hashlib.sha256(manifest.read_bytes()).hexdigest()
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
        users = stage_files(snapshot / 'files/freshrss-data.tar.gz', stage)
        if not combined:
            return
        pg('createdb', '-U', 'postgres', '-O', 'freshrss', db)
        created = True
        with (snapshot / 'postgres/freshrss.dump').open('rb') as dump:
            pg('pg_restore', '--exit-on-error', '-U', 'postgres', '--no-owner',
               '--role=freshrss', '-d', db, source=dump)
        verify_db(db, users)
        if live:
            authorize_pair(identity)
        checked_files(snapshot, True)
        ensure(hashlib.sha256(manifest.read_bytes()).hexdigest() == identity)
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
            try:
                shutil.rmtree(stage)
            finally:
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
    except Exception:  # noqa: BLE001 - never disclose restored values or paths in a traceback
        sys.exit('Recovery failed. Keep access closed and inspect both components.')
