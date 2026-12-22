#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Rehearse a package-only release on an isolated PostgreSQL fixture."""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
import time

HERE = Path(__file__).resolve().parent
IMAGES = json.loads((HERE / 'startup-images.json').read_bytes())


def command(*args, data=None, timeout=100):
    proc = subprocess.run(args, input=data, capture_output=True, timeout=timeout)
    if proc.returncode:
        # Never log environment arguments (even the throwaway credentials).
        raise RuntimeError(f'{args[0]} {args[1]} failed: {proc.stderr[-320:]!r}')
    return proc.stdout


def docker(*args, **kwargs):
    return command('docker', *args, **kwargs)


def inspect(ident):
    return json.loads(docker('inspect', ident))[0]


def validate(pins):
    for image in pins.values():
        if not re.fullmatch('sha256:[0-9a-f]{64}', image) or inspect(image)['Id'] != image:
            raise ValueError('Expected an installed pinned image')
    old, new = (inspect(pins[k]) for k in ('base', 'imageId'))
    if old['Config'] != new['Config'] or old['RootFS']['Layers'] != new['RootFS']['Layers'][:-1]:
        raise ValueError('Expected one package layer and unchanged image configuration')


@contextlib.contextmanager
def container(image, net, user, env, mounts, memory, *, command=()):
    args = ['run', '-d', '--pull=never', '--network', net, '--user', user,
            '--read-only', '--no-healthcheck', '--log-driver', 'none', '--cap-drop', 'ALL',
            '--security-opt', 'no-new-privileges', '--cpus', '1', '--memory', memory, '--pids-limit', '128']
    for key, value in env.items():
        args.extend(('-e', f'{key}={value}'))
    for src, dst in mounts:
        args.extend(('--mount', f'type=bind,src={src},dst={dst}'))
    ident = docker(*args, image, *command).decode().strip()
    if not re.fullmatch('[a-f0-9]{64}', ident):
        raise RuntimeError('No container ID')
    try:
        obj = inspect(ident)
        if obj['Image'] != image or obj['HostConfig']['NetworkMode'] != net:
            raise RuntimeError('Container binding changed')
        yield ident
    finally:
        docker('rm', '-fv', ident)


def ready(ident, *check):
    for _ in range(60):
        try:
            docker('exec', ident, *check, timeout=8)
            return
        except RuntimeError as err:
            if not inspect(ident)['State']['Running']:
                raise RuntimeError('Fixture stopped during startup') from err
            time.sleep(0.5)
    raise RuntimeError('Fixture never became ready')


def snapshot(db):
    dump = docker('exec', db, 'pg_dump', '-U', 'fixture', '-d', 'fixture',
                  '--no-owner', '--no-privileges', '--no-comments')
    # PostgreSQL randomizes the psql restriction marker on each dump.
    content = b'\n'.join(line for line in dump.splitlines()
                         if not re.fullmatch(rb'\\(?:un)?restrict [a-zA-Z0-9]+', line))
    if b'CREATE TABLE' not in content or b'COPY public.' not in content:
        raise RuntimeError('Missing schema or data')
    return hashlib.sha256(content).hexdigest()


def exercise(app, pid, service, admin):
    if service == 'projects':
        params = [x for k, v in admin.items() for x in ('-e', f'{k}={v}')]
        check = (HERE.parent / 'projects-redis-final/native.cjs').read_bytes()
        result = json.loads(docker('exec', '-i', *params, app, 'node', '-', data=check))
        if not result['passed'] or not result['nativeLoginAndProjectBoardCardEditDelete']:
            raise RuntimeError('Projects workflow failed')
    else:
        test = """
            import {chromium} from '../../../portal/node_modules/playwright/index.mjs';
            import {exerciseExpenses} from './spliit-workflow.mjs';
            const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
            try { await exerciseExpenses(browser, 'http://127.0.0.1:3000'); }
            finally { await browser.close(); }
        """
        subprocess.run(['nsenter', '-t', pid, '-n', 'node', '--input-type=module', '-e', test],
                       cwd=HERE, check=True, timeout=110)


def rehearse(service, work, sso_only=False):
    pins = IMAGES[service]
    validate(pins)
    password = secrets.token_hex(24)
    dbenv = dict(POSTGRES_USER='fixture', POSTGRES_PASSWORD=password, POSTGRES_DB='fixture')
    url = f'postgresql://fixture:{password}@127.0.0.1:5432/fixture'
    admin = dict(DEFAULT_ADMIN_EMAIL='fixture@example.invalid', DEFAULT_ADMIN_PASSWORD=password,
                 DEFAULT_ADMIN_NAME='Fictional Check', DEFAULT_ADMIN_USERNAME='fixture')
    projects = service == 'projects'
    appenv = (dict(DATABASE_URL=url, SECRET_KEY=secrets.token_hex(32), BASE_URL='http://127.0.0.1:1337',
                   OIDC_ENFORCED='false', OIDC_ISSUER='', LOG_FILE='/dev/null', WEBHOOKS='[]')
              if projects else dict(BASE_URL='http://127.0.0.1:3000', POSTGRES_PRISMA_URL=url,
                                    POSTGRES_URL_NON_POOLING=url, NEXT_TELEMETRY_DISABLED='1',
                                    CHECKPOINT_DISABLE='1', PRISMA_HIDE_UPDATE_MESSAGE='1',
                                    ANALYTICS_PROVIDER='', ENABLE_EXPENSE_DOCUMENTS='false',
                                    ENABLE_RECEIPT_EXTRACT='false', ENABLE_CATEGORY_EXTRACT='false'))
    appdirs = (['/app/logs', '/app/.tmp', '/app/attachments', '/app/public/user-avatars',
                '/app/public/project-background-images'] if projects else ['/usr/app/.next/cache'])
    check = (['node', './healthcheck.js'] if projects else
             ['node', '-e', "fetch('http://127.0.0.1:3000/api/health/readiness').then(r=>process.exit(r.ok?0:1))"])

    def mounts(name, uid, paths):
        result = []
        for index, dest in enumerate(paths):
            folder = work / f'{name}-{index}'
            folder.mkdir(mode=0o700)
            os.chown(folder, uid, uid)
            result.append((folder, dest))
        return result

    dbdirs = mounts('db', 70, ['/var/lib/postgresql/data', '/var/run/postgresql', '/tmp'])
    results = []
    with container(pins['database'], 'none', '70:70', dbenv, dbdirs, '320m') as db:
        ready(db, 'pg_isready', '-h', '127.0.0.1', '-U', 'fixture', '-d', 'fixture')
        pid = str(inspect(db)['State']['Pid'])
        if int(pid) <= 1 or len(command('nsenter', '-t', pid, '-n', 'ip', '-o', 'link').splitlines()) != 1:
            raise RuntimeError('PostgreSQL must have only loopback')
        for step, image in enumerate(('base', 'imageId', 'base', 'imageId')):
            before = snapshot(db) if step else None
            # The Projects seed re-hashes the admin password on every boot.
            # Supply it only for the initial creation of this synthetic DB.
            env = dict(appenv)
            if projects and not step:
                env.update(admin)
            elif projects:
                env.update(DEFAULT_ADMIN_EMAIL='', DEFAULT_ADMIN_PASSWORD='')
            dirs = mounts(f'app{step}', 1000, ['/tmp', *appdirs])
            with container(pins[image], 'container:' + db, '1000:1000', env, dirs, '512m') as app:
                ready(app, *check)
                if step and before != snapshot(db):
                    raise RuntimeError('Startup modified the restored fixture')
                if not sso_only or not step:
                    exercise(app, pid, service, admin)
                if sso_only:
                    # Preserve a populated SSO-only tenant across upgrade, rollback and retry.
                    query = ['exec', db, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'fixture', '-d', 'fixture']
                    if not step:
                        docker(*query, '-qc', 'UPDATE user_account SET is_sso=TRUE, is_admin=FALSE, password=NULL')
                    ok = docker(*query, '-Atqc', 'SELECT count(*)>0 AND bool_and(is_sso AND NOT is_admin '
                                'AND password IS NULL) FROM user_account')
                    if ok.strip() != b't':
                        raise RuntimeError('Projects startup changed the synthetic account')
                results.append(dict(image=pins[image], fresh=not step, preserved=bool(step),
                                    workflow=not sso_only or not step, ssoOnlyChecked=sso_only))
    return dict(service=service, database=pins['database'], stages=results, externalNetwork=False,
                productionData=False, deploymentPermission=False)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('service', choices=IMAGES)
    parser.add_argument('--sso-only', action='store_true', help='Exercise Projects without a local admin after setup')
    args = parser.parse_args()
    if args.sso_only and args.service != 'projects':
        parser.error('--sso-only requires projects')
    os.umask(0o077)
    temp = Path(os.environ['TMPDIR']).resolve(strict=True)
    if not temp.is_relative_to('/var/tmp/codex') or temp == Path('/var/tmp/codex'):
        raise SystemExit('Provide a private on-disk task directory as TMPDIR')
    with tempfile.TemporaryDirectory(dir=temp) as td:
        print(json.dumps(rehearse(args.service, Path(td), args.sso_only), indent=2))
