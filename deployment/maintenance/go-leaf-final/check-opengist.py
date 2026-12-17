"""Two fictional native accounts, disposable SQLite and private HTTP Git.

No production mount, identity provider or credentials. The fixture network is
loopback or internal-only. Reports contain no session tokens.
"""
import argparse
import base64
from datetime import date, timedelta
import hashlib
import io
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import socket
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import time
import zipfile

import requests

if not __debug__:
    raise SystemExit('Fixture assertions must be enabled')
os.umask(0o077)
parser = argparse.ArgumentParser()
parser.add_argument('--old', action='store_true')
parser.add_argument('--image-id')
parser.add_argument('--output')
parser.add_argument('--isolated-binary', type=Path,
                    help='Run the pinned binary in an offline, unprivileged worker')
parser.add_argument('--upgrade-from', type=Path,
                    help='Seed the disposable database with the pinned 1.15.2 binary')
parser.add_argument('--post-logout', action='store_true',
                    help='Use the native logout form introduced in 1.16.0')
parser.add_argument('--account-cleanup', action='store_true',
                    help='Require the separately pinned 1.16.0 account cleanup build')
options = parser.parse_args()
assert sum(bool(v) for v in (options.old, options.image_id, options.isolated_binary)) <= 1
binary = options.isolated_binary
previous = options.upgrade_from
if (previous or options.account_cleanup) and not binary:
    parser.error('--upgrade-from and --account-cleanup require --isolated-binary')


def pinned_binary(path, expected):
    assert path.is_absolute() and not path.is_symlink() and path.is_file()
    with path.open('rb') as f:
        digest = hashlib.file_digest(f, 'sha256').hexdigest()
    assert digest == expected, 'Unexpected Opengist binary'
    return digest


if binary:
    assert not options.old and options.output and Path(options.output).is_absolute()
    assert os.geteuid() != 0 and not Path('/var/run/docker.sock').exists()
    assert [name for _, name in socket.if_nameindex()] == ['lo']
    expected = ('9d45f4903635d958678b5b3078429660da37b4b72c43b4a7a6cce3b562393c6c'
                if options.account_cleanup else
                'b65fe213831ddfab436cfdc26147ab8bb0be72ce03e5ba5d8015d33babe95e35')
    binary_sha256 = pinned_binary(binary, expected)
    if previous:
        previous_sha256 = pinned_binary(previous, 'de701fc72ee48002916e7b1678ec3569a796b5c1e3c8d729bcef8882bd33c2b7')
    options.post_logout = True
if options.image_id:
    assert re.fullmatch(r'sha256:[a-f0-9]{64}', options.image_id)
    assert options.output and Path(options.output).is_absolute()
BASELINE = options.old
IMAGE = ('sha256:abd991c0904ccf14825d48ece22a203a9df41fbbc8b58236831a287d3f1ad448'
         if BASELINE else 'utilibre-opengist:1.15.2-go-security-20261011')
IMAGE = options.image_id or IMAGE
NAME = 'maintenance-opengist-go-native'
NETWORK = 'maintenance-opengist-go-native'
SUBNET = '172.29.242.0/28'
BASE = 'http://127.0.0.1:6157' if binary else 'http://172.29.242.2:6157'
HERE = Path(__file__).resolve().parent
OUT = Path('/var/lib/utilibre-maintenance/go-leaf-final-20261011/output/' +
           ('opengist-old-native.json' if BASELINE else 'opengist-native.json'))
OUT = Path(options.output) if options.output else OUT


def docker(*args):
    return subprocess.check_output(['docker', *args], text=True, stderr=subprocess.PIPE).strip()


def csrf(text):
    found = re.search(r'name="_csrf"[^>]*value="([^"]+)"', text)
    if not found:
        found = re.search(r'value="([^"]+)"[^>]*name="_csrf"', text)
    assert found, 'Native CSRF field missing'
    return found.group(1)


def request(session, method, path, **kwargs):
    # Test-only HTTP inside the isolated network, not a production cookie change.
    for cookie in session.cookies:
        cookie.secure = False
    session.trust_env = False
    return session.request(method, BASE + path, timeout=15, **kwargs)


def enroll_fixture_mfa(session):
    """Use the native enrollment form only inside the pinned, loopback-only trial."""
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.twofactor.totp import TOTP

    assert binary and BASE == 'http://127.0.0.1:6157'
    path = '/-/settings/totp/generate'
    page = request(session, 'GET', path, allow_redirects=False)
    assert page.status_code == 200
    field = re.search(r'<code[^>]*>\s*([A-Z2-7]+)\s*</code>', page.text)
    assert field, 'Missing fixture enrollment code'
    seed = field.group(1)
    generator = TOTP(base64.b32decode(seed + '=' * (-len(seed) % 8)), 6, hashes.SHA1(), 30)
    response = request(session, 'POST', path, data={
        '_csrf': csrf(page.text), 'code': generator.generate(int(time.time())).decode()},
        allow_redirects=False)
    assert response.status_code == 200 and 'recovery' in response.text.lower()
    return generator


def account(username):
    session = requests.Session()
    password = secrets.token_urlsafe(24)
    page = request(session, 'GET', '/-/register')
    response = request(session, 'POST', '/-/register', data={'username': username,
        'password': password, '_csrf': csrf(page.text)}, allow_redirects=False)
    assert response.status_code == 302, 'Native registration failed'
    page = request(session, 'GET', '/-/settings/access-tokens')
    response = request(session, 'POST', '/-/settings/access-tokens', data={
        'name': 'Fictional compiler verification', 'scope_gist': '2', 'scope_user': '2',
        'expires_at': str(date.today() + timedelta(days=1)), '_csrf': csrf(page.text)},
        allow_redirects=False)
    assert response.status_code == 302
    token = re.search(r'og_[A-Za-z0-9_-]+', request(session, 'GET', '/-/settings/access-tokens').text)
    assert token, 'Native token creation failed'
    return {'session': session, 'username': username, 'password': password, 'token': token.group(0)}


def api(user, method, path, body=None, status=200):
    session = requests.Session()
    headers = {'Authorization': 'Bearer ' + user['token']} if user else {}
    response = request(session, method, '/api' + path, json=body, headers=headers)
    assert response.status_code == status, (method, path, response.status_code)
    return response


def git(user, *args, cwd=None, success=True):
    env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
    env.update({'GIT_TERMINAL_PROMPT': '0', 'GIT_CONFIG_NOSYSTEM': '1',
                'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_COUNT': '1',
                'GIT_CONFIG_KEY_0': 'credential.helper', 'GIT_CONFIG_VALUE_0': ''})
    if user:
        auth = base64.b64encode((user['username'] + ':' + user['token']).encode()).decode()
        env.update({'GIT_CONFIG_COUNT': '2', 'GIT_CONFIG_KEY_1': 'http.extraHeader',
                    'GIT_CONFIG_VALUE_1': 'Authorization: Basic ' + auth})
    result = subprocess.run(['git', *args], cwd=cwd, env=env, text=True,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
    assert (result.returncode == 0) == success, 'Native Git result differed from the expected authorization'
    return result.stdout


def launch(executable, home):
    env = dict(os.environ, HOME=home, OG_OPENGIST_HOME=home,
               OG_EXTERNAL_URL=BASE, OG_HTTP_HOST='127.0.0.1')
    return subprocess.Popen([executable, '--config', HERE.parent / 'opengist-stage.yml'],
                            env=env, cwd=home, stdout=subprocess.DEVNULL)


def stop(server):
    server.terminate()
    try:
        return server.wait(timeout=10)
    except subprocess.TimeoutExpired:
        server.kill()
        return server.wait(timeout=5)


def ready(process):
    anonymous = requests.Session()
    for _ in range(60):
        try:
            if request(anonymous, 'GET', '/healthcheck').status_code == 200:
                assert not process or process.poll() is None
                break
        except requests.RequestException:
            pass
        time.sleep(.5)
    else:
        raise AssertionError('Native Opengist startup failed')


def cold_copy(home, backup):
    # Only the temporary fixture's own files. Opengist recreates its two
    # executable/config symlinks. No externally supplied archive is accepted.
    def include(member):
        if member.name in ('opengist/symlinks/config.yml', 'opengist/symlinks/opengist'):
            assert member.issym()
            return None
        assert member.isfile() or member.isdir(), member.name
        return member

    with tarfile.open(backup, 'w:gz', dereference=False) as archive:
        archive.add(home, 'opengist', filter=include)
    with backup.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').digest()


def check_index(owner, gists):
    ident, *hidden = gists
    page = request(owner['session'], 'GET', '/-/admin-panel/actions')
    assert page.status_code == 200
    response = request(owner['session'], 'POST', '/-/admin-panel/index-gists',
                       data={'_csrf': csrf(page.text)}, allow_redirects=False)
    assert response.status_code in (302, 303)
    assert response.headers['Location'].endswith('/-/admin-panel/actions?run=1')
    for _ in range(40):
        result = request(requests.Session(), 'GET', '/-/search', params={'q': 'Fictional'})
        if result.status_code == 200 and '/fictional-owner/' + ident in result.text:
            assert all('/fictional-owner/' + item not in result.text for item in hidden)
            return
        time.sleep(.25)
    raise AssertionError('Upgraded public snippet missing from search')


created = False
network_created = False
process = scratch = recovery = None
try:
    if binary:
        scratch = tempfile.TemporaryDirectory(prefix='opengist-native-')
        process = launch(previous or binary, scratch.name)
    else:
        assert not docker('ps', '-aq', '--filter', 'name=^/' + NAME + '$')
        ids = docker('network', 'ls', '-q').split()
        for network in json.loads(docker('network', 'inspect', *ids)):
            for entry in network.get('IPAM', {}).get('Config') or []:
                if entry.get('Subnet'):
                    assigned = ipaddress.ip_network(entry['Subnet'])
                    assert assigned.version != 4 or not assigned.overlaps(ipaddress.ip_network(SUBNET)), 'Fixture subnet in use'
        docker('network', 'create', '--internal', '--subnet', SUBNET, NETWORK)
        network_created = True
        docker('run', '-d', '--name', NAME, '--network', NETWORK, '--ip', '172.29.242.2',
            '--read-only', '--user', '1000:1000', '--cap-drop', 'ALL',
            '--security-opt', 'no-new-privileges:true', '--memory', '512m', '--cpus', '1',
            '--pids-limit', '128', '--log-driver', 'none', '--tmpfs', '/tmp:rw,size=32m,mode=1777',
            '--tmpfs', '/opengist:rw,size=96m,uid=1000,gid=1000',
            '-v', str(HERE.parent / 'opengist-stage.yml') + ':/config.yml:ro',
            '-e', 'OG_EXTERNAL_URL=' + BASE, IMAGE)
        created = True
    ready(process)
    owner = account('fictional-owner')
    page = request(owner['session'], 'GET', '/-/admin-panel/configuration')
    response = request(owner['session'], 'PUT', '/-/admin-panel/set-config', data={
        'key': 'disable-gravatar', 'value': '1', '_csrf': csrf(page.text)})
    assert response.status_code == 200
    other = account('fictional-other')
    # The normal Git client must keep working with an existing access token
    # after the owner enables a second factor, including across an upgrade.
    owner_mfa = enroll_fixture_mfa(owner['session']) if binary else None
    gists = []
    visibilities = ['public', 'unlisted', 'private']
    for visibility in visibilities:
        gist = api(owner, 'POST', '/gists', {'title': 'Fictional compiler check',
            'visibility': visibility, 'files': {'example.txt': {'content': 'Fictional one\n'}}}, 201).json()
        ident = gist['id']
        gists.append(ident)
    if previous:
        expired = api(owner, 'POST', '/gists', {'title': 'Temporary sample',
            'visibility': 'public', 'files': {'temporary.txt': {'content': 'Old sample'}}}, 201).json()['id']
        # Age one synthetic row while the old process is stopped. The new
        # version starts expiry cleanup immediately, before the next cron run.
        exit_code = stop(process)
        assert exit_code in (0, -15), 'Unexpected exit during version transition'
        recovery = tempfile.TemporaryDirectory(prefix='opengist-recovery-')
        backup = Path(recovery.name) / 'data.tar.gz'
        database = (Path(scratch.name) / 'opengist.db').as_uri()
        with sqlite3.connect(database + '?mode=rw', uri=True) as db:
            assert db.execute('update gists set expires_at=1 where uuid=?', (expired,)).rowcount == 1
        db.close()
        checksum = cold_copy(scratch.name, backup)
        process = launch(binary, scratch.name)
        ready(process)
        with sqlite3.connect(database + '?mode=ro', uri=True) as db:
            for _ in range(40):
                if not db.execute('select 1 from gists where uuid=?', (expired,)).fetchone():
                    break
                time.sleep(.25)
            else:
                raise AssertionError('Expired synthetic row remains after startup')
        db.close()
        api(owner, 'GET', '/gists/' + expired, status=404)
        check_index(owner, gists)
    for visibility, ident in zip(visibilities, gists, strict=True):
        original = api(owner, 'GET', '/gists/' + ident).json()
        if previous:
            link = '/fictional-owner/' + ident
            assert request(owner['session'], 'GET', link).status_code == 200
            assert request(requests.Session(), 'GET', link).status_code == (404 if visibility == 'private' else 200)
        assert original['files']['example.txt']['content'] == 'Fictional one\n'
        for user in [None, other]:
            api(user, 'GET', '/gists/' + ident, status=404 if visibility == 'private' else 200)
        api(owner, 'PATCH', '/gists/' + ident, {'files': {'example.txt': {'content': 'Fictional two\n'}}})
        assert len(api(owner, 'GET', '/gists/' + ident + '/commits').json()) >= 2
        archive = request(owner['session'], 'GET', '/fictional-owner/' + ident + '/archive/HEAD')
        assert archive.status_code == 200
        with zipfile.ZipFile(io.BytesIO(archive.content)) as contents:
            filename = next(n for n in contents.namelist() if n.endswith('example.txt'))
            assert contents.read(filename) == b'Fictional two\n'
        if visibility == 'private':
            url = BASE + '/fictional-owner/' + ident
            for user in [None, other]:
                git(user, 'ls-remote', url, success=False)
            with tempfile.TemporaryDirectory(prefix='opengist-native-', dir=scratch.name if binary else '/run') as temp:
                repo = Path(temp) / 'repo'
                git(owner, 'clone', '--quiet', url, str(repo))
                assert (repo / 'example.txt').read_text() == 'Fictional two\n'
                (repo / 'example.txt').write_text('Fictional Git roundtrip\n')
                git(owner, 'add', 'example.txt', cwd=repo)
                git(owner, '-c', 'user.name=Fictional fixture', '-c', 'user.email=fixture@example.invalid',
                    'commit', '--quiet', '-m', 'Fictional native test', cwd=repo)
                git(owner, 'push', '--quiet', 'origin', 'HEAD', cwd=repo)
                actual = api(owner, 'GET', '/gists/' + ident).json()
                assert actual['files']['example.txt']['content'] == 'Fictional Git roundtrip\n'
                reopened = Path(temp) / 'reopened'
                git(owner, 'clone', '--quiet', url, str(reopened))
                assert (reopened / 'example.txt').read_text() == 'Fictional Git roundtrip\n'
    for ident in gists:
        api(owner, 'DELETE', '/gists/' + ident, status=204)
        api(owner, 'GET', '/gists/' + ident, status=404)
    for user in [other, owner]:
        if options.post_logout:
            settings = request(user['session'], 'GET', '/-/settings')
            response = request(user['session'], 'POST', '/-/logout',
                               data={'_csrf': csrf(settings.text)}, allow_redirects=False)
            assert response.status_code in (302, 303)
            assert request(user['session'], 'GET', '/-/settings',
                           allow_redirects=False).status_code in (302, 303)
        else:
            request(user['session'], 'GET', '/-/logout')
        page = request(user['session'], 'GET', '/-/login')
        response = request(user['session'], 'POST', '/-/login', data={
            'username': user['username'], 'password': user['password'], '_csrf': csrf(page.text)},
            allow_redirects=False)
        assert response.status_code == 302
        if user is owner and owner_mfa:
            challenge = request(user['session'], 'GET', '/mfa', allow_redirects=False)
            assert challenge.status_code == 200 and '/mfa/totp/assertion' in challenge.text
            response = request(user['session'], 'POST', '/mfa/totp/assertion', data={
                '_csrf': csrf(challenge.text), 'code': owner_mfa.generate(int(time.time())).decode()},
                allow_redirects=False)
            assert response.status_code in (302, 303)
        page = request(user['session'], 'GET', '/-/settings')
        assert page.status_code == 200 and page.url == BASE + '/-/settings'
        response = request(user['session'], 'DELETE', '/-/settings/account',
            headers={'X-CSRF-Token': csrf(page.text)}, allow_redirects=False)
        assert response.status_code == 302, ('Native account deletion', response.status_code)
        api(user, 'GET', '/gists', status=401)
        if binary:
            fixture_db = (Path(scratch.name) / 'opengist.db').as_uri() + '?mode=ro'
            with sqlite3.connect(fixture_db, uri=True) as db:
                # Deleting the other reader must leave the owner's enrollment alone.
                remaining = 1 if user is other else 0
                assert db.execute('select count(*) from totps').fetchone() == (remaining,)
                assert db.execute('select count(*) from users').fetchone() == (remaining,)
                assert db.execute('pragma foreign_key_check').fetchall() == []
            db.close()
    identity = ({'binarySha256': binary_sha256, 'disposableSqlite': True} if binary else
                {'image': IMAGE, 'imageId': docker('image', 'inspect', IMAGE, '--format', '{{.Id}}'),
                 'blankRamOnlySqlite': True})
    if previous:
        # Rehearse restoring the original version after deleting all test records.
        exit_code = stop(process)
        assert exit_code in (0, -15)
        with backup.open('rb') as f:
            assert hashlib.file_digest(f, 'sha256').digest() == checksum
        with tarfile.open(backup, 'r:gz') as archive:
            archive.extractall(recovery.name, filter='data')
        restored = Path(recovery.name) / 'opengist'
        with sqlite3.connect((restored / 'opengist.db').as_uri() + '?mode=ro', uri=True) as db:
            assert db.execute('pragma integrity_check').fetchall() == [('ok',)]
            assert db.execute('select expires_at from gists where uuid=?', (expired,)).fetchone() == (1,)
        db.close()
        process = launch(previous, str(restored))
        ready(process)
        for visibility, ident in zip(visibilities, gists, strict=True):
            recovered = api(owner, 'GET', '/gists/' + ident).json()
            assert recovered['files']['example.txt']['content'] == 'Fictional one\n'
            assert recovered['visibility'] == visibility
            api(None, 'GET', '/gists/' + ident, status=404 if visibility == 'private' else 200)
        git(owner, 'ls-remote', BASE + '/fictional-owner/' + gists[-1])
        identity.update(indexRebuildAndSearch=True, coldRestoreOnPriorBinary=True,
                        startupExpiryAndRestore=True, fullSnippetLinks=True)
        identity['upgradeFromSha256'] = previous_sha256
    report = {'passed': True, **identity, 'postLogout': options.post_logout,
        'twoNativeAccountsLogin': True, 'mfaLoginAndGitToken': bool(owner_mfa),
        'storedEnrollmentClearedWithOwner': bool(owner_mfa),
        'visibilities': visibilities,
        'privateAnonymousAndOtherAccountDenied': True, 'createEditCommitsZip': True,
        'privateGitClonePushReopen': True, 'gistsAndAccountsDeletedNatively': True,
        'network': 'internal-only, no production mounts, tokens kept in memory',
        'limitation': 'Isolated native HTTP/API and Git; production OIDC and real browsers not replayed.'}
    OUT.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report))
finally:
    if process:
        stop(process)
    if scratch:
        scratch.cleanup()
    if recovery:
        recovery.cleanup()
    if created:
        docker('rm', '-f', NAME)
    if network_created:
        docker('network', 'rm', NETWORK)
