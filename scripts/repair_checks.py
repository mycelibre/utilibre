"""Fixed reviewed offline regression adapters. Never discover executable tests."""
import json
from pathlib import Path
import shutil
import tempfile
import re

from repair_runtime import ROOT, repo_file, run, sha256, write_private

POLICY = ROOT / 'deployment/maintenance/offline-checks.v1.json'
# Commands are code-reviewed adapters, not arbitrary manifest/scanner instructions.
COMMANDS = {
    'searx-log-redaction': ['python3', 'scripts/test-searx-redaction.py'],
    'searx-pagination': ['python3', 'scripts/test-searx-pagination-config.py'],
    'searx-update-safety': ['python3', 'scripts/test-searxng-maintain.py'],
    'privatebin-upload-boundary': ['node', '--test', 'deployment/utilibre/tests/privatebin-upload-limit.test.mjs'],
    'drawio-native-config': ['node', '--test', 'deployment/toolbox/tests/drawio-config.test.mjs'],
    'resume-discovery': ['node', '--test', 'deployment/expanded/resume-start.test.mjs'],
    'temporary-content-backup-policy': ['node', '--test', 'deployment/utilibre/tests/backup-policy.test.mjs'],
    'shared-assessment-and-alert-policy': ['node', '--test', 'deployment/maintenance/maintenance.test.mjs'],
    'freshrss-bootstrap-behavior': ['node', '--test', 'deployment/utilibre/tests/freshrss-bootstrap.test.mjs'],
    'account-and-proxy-policy': ['node', '--test', 'deployment/utilibre/tests/account-security.test.mjs'],
    'breezewiki-privacy-boundaries': ['node', '--test', 'deployment/expanded/tests/wiki-privacy.test.mjs'],
    'safetwitch-media-boundaries': ['node', '--test', 'deployment/community/tests/safetwitch-gateway.test.mjs'],
    'lyrics-proxy-behavior': ['node', '--test', 'deployment/community/lrclib-server.test.mjs'],
    'restic-synthetic-retention-and-restore': ['node', '--test', 'deployment/storagebox/retention.test.mjs'],
}


def verify_check(check, evidence=None, sandbox_binary=None):
    if (check.get('id') not in COMMANDS or check.get('approval') != 'existing-offline-regression'
            or check.get('network') != 'none' or check.get('deployPermission') is not False):
        raise ValueError('Unreviewed command adapter or authority')
    if not check.get('files') or len({f['path'] for f in check['files']}) != len(check['files']):
        raise ValueError('Missing/duplicate prerequisite files')
    for entry in check['files']:
        if sha256(repo_file(entry['path'])) != entry['sha256']:
            raise ValueError('Regression input changed without review: ' + entry['path'])
    sandbox_binary = sandbox_binary or shutil.which('bwrap')
    if not sandbox_binary:
        raise RuntimeError('Pinned sandbox required; refusing unsandboxed regression execution')
    with tempfile.TemporaryDirectory(prefix='utilibre-offline-test-', dir='/tmp') as directory:
        root = Path(directory)
        for entry in check['files']:
            dest = root / entry['path']
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(repo_file(entry['path']), dest)
            if entry.get('executable'):
                dest.chmod(0o755)
            if sha256(dest) != entry['sha256']:
                raise ValueError('Input changed during isolated copy')
        # No production .env, credentials, database, user content or socket is
        # copied. These reviewed tests use mocks/synthetic temp files only.
        command = COMMANDS[check['id']]
        if command[:2] == ['node', '--test']:
            # Keep the same Node test runner, but retain individual errors when
            # the outer sandbox refuses nested spawnSync operations.
            command = [*command[:2], '--test-isolation=none', *command[2:]]
        if sandbox_binary:
            from repair_archive_inputs import sandbox_program
            node = Path(shutil.which('node') or '/not-installed-node').resolve(strict=True)
            awk = Path(shutil.which('awk') or '/not-installed-awk').resolve(strict=True)
            command = [sandbox_program(sandbox_binary), '--unshare-all', '--new-session', '--die-with-parent',
                '--cap-drop', 'ALL', '--clearenv', '--setenv', 'PATH', '/runtime:/usr/bin:/bin',
                '--setenv', 'HOME', '/tmp', '--setenv', 'PYTHONDONTWRITEBYTECODE', '1',
                '--setenv', 'LC_ALL', 'C.UTF-8', '--setenv', 'GOMAXPROCS', '2',
                '--ro-bind', '/usr', '/usr', '--symlink', 'usr/bin', '/bin',
                '--ro-bind', str(node), '/runtime/node',
                '--ro-bind', str(awk), '/runtime/awk',
                '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
                '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp',
                '--ro-bind', directory, '/work', '--chdir', '/work', *command]
        result = run(command, cwd=root, env={'HOME': directory}, timeout=60,
                     accepted=tuple(range(0, 256)))
        after = all(sha256(root / e['path']) == e['sha256'] for e in check['files'])
        if evidence:
            write_private(evidence / (check['id'] + '.log'),
                          result.stdout.decode(errors='replace') + result.stderr.decode(errors='replace'))
        if result.returncode or not after:
            raise RuntimeError('Regression failed or changed its source snapshot')
    return {'id': check['id'], 'components': check['components'], 'status': 'passed',
            'environment': ('network namespace; read-only copied inputs; synthetic/mocked dependencies' if sandbox_binary
                            else 'copied inputs; synthetic/mocked dependencies; no live checks'),
            'baseline': 'historical baseline not reproduced by this adapter',
            'nodeSha256': sha256(Path(shutil.which('node')).resolve()) if command else None,
            'inputs': check['files']}


def verify_all(evidence, sandbox_binary=None):
    policy = json.loads(POLICY.read_text())
    if policy.get('schemaVersion') != 1 or {r['id'] for r in policy['checks']} != set(COMMANDS):
        raise ValueError('Offline check policy is incomplete or unsupported')
    results = []
    for check in policy['checks']:
        try:
            results.append(verify_check(check, evidence, sandbox_binary))
        except (OSError, RuntimeError, ValueError) as error:
            if hasattr(error, 'stderr'):
                write_private(evidence / (check['id'] + '.failure.log'),
                    str(error) + '\n' + error.stdout.decode(errors='replace') + error.stderr.decode(errors='replace'))
            results.append({'id': check['id'], 'components': check['components'],
                            'status': 'failed', 'reason': str(error)})
    return results


IMAGE_COMMANDS = {
    'wallabag-otphp-native': ['php', '/check'],
    'wallabag-private-library-native': ['php', '/check'],
    'simplelogin-vendor-native': ['/code/.venv/bin/python', '/check'],
    'grist-image-native': ['node', '/check', '{"image-size":["/grist/node_modules/image-size"]}'],
}


def image_options(identity):
    """No caller-controlled mounts, environment, networking or privileges."""
    if identity != 'wallabag-private-library-native':
        return []
    # All writable application state is disposable RAM-backed storage. Nothing
    # from production's Compose environment or database directories is loaded.
    return ['--user', '4007:4007',
        '--tmpfs', '/app/var:rw,size=96m,uid=4007,gid=4007,mode=0700,noexec,nosuid',
        '--tmpfs', '/app/data:rw,size=16m,uid=4007,gid=4007,mode=0700,noexec,nosuid',
        '--env', 'UTILIBRE_ISOLATED_REGRESSION=1', '--env', 'APP_ENV=prod', '--env', 'APP_DEBUG=0',
        '--env', 'APP_SECRET=fictional-isolated-regression-not-a-production-secret',
        '--env', 'DATABASE_URL=sqlite:////app/data/db/isolated-regression.sqlite',
        '--env', 'WALLABAG_BASE_URL=http://isolated.example.invalid',
        '--env', 'MAILER_DSN=null://null', '--env', 'SENTRY_DSN=',
        '--env', 'WALLABAG_REGISTRATION_ENABLED=0', '--env', 'WALLABAG_CONFIRMATION_ENABLED=0',
        '--env', 'WALLABAG_CAPTCHA_ENABLED=0', '--env', 'DEFAULT_LOCALE=en',
        '--env', 'WALLABAG_TABLE_PREFIX=wallabag_', '--env', 'WALLABAG_LOG_LEVEL=error',
        '--env', 'WALLABAG_FROM_EMAIL=fictional@example.invalid',
        '--env', 'WALLABAG_TWOFACTOR_SENDER=fictional@example.invalid',
        '--env', 'WALLABAG_SERVER_NAME=Isolated regression',
        '--env', 'WALLABAG_SITE_CONFIG_FOLDERS=/app/vendor/j0k3r/graby-site-config',
        '--env', 'WALLABAG_USER_AGENT=Isolated-regression-no-network',
        '--env', 'WALLABAG_ARTICLE_REPORTING_URL=',
        '--env', 'WALLABAG_OAUTH_ACCESS_TOKEN_LIFETIME=3600',
        '--env', 'WALLABAG_OAUTH_REFRESH_TOKEN_LIFETIME=7200',
        '--env', 'WALLABAG_RABBITMQ_PREFETCH_COUNT=1',
        '--env', 'RABBITMQ_URL=amqp://unused:unused@127.0.0.1:1/unused',
        '--env', 'REDIS_URL=redis://127.0.0.1:1']


def verify_image(check, evidence):
    """Explicit opt-in, disposable containers only; no live config/state mounts."""
    if (check['id'] not in IMAGE_COMMANDS or check.get('approval') != 'existing-isolated-image-regression'
            or check.get('network') != 'none' or check.get('deployPermission') is not False
            or not re.fullmatch(r'sha256:[a-f0-9]{64}', check['image'])):
        raise ValueError('Unreviewed native artifact adapter')
    script = repo_file(check['test'])
    if sha256(script) != check['testSha256']:
        raise ValueError('Native test drift')
    if run(['docker', 'image', 'inspect', '--format', '{{.Id}}', check['image']]).stdout.decode().strip() != check['image']:
        raise ValueError('Local immutable image is unavailable')
    entry, *args = IMAGE_COMMANDS[check['id']]
    with tempfile.TemporaryDirectory(prefix='utilibre-native-regression-', dir='/tmp') as temp:
        cidfile = Path(temp) / 'owned-container.id'
        try:
            created = run(['docker', 'create', '--pull=never', '--network', 'none', '--read-only',
                '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true', '--memory', '256m',
                '--memory-swap', '256m', '--cpus', '1', '--pids-limit', '64', '--log-driver', 'none',
                '--tmpfs', '/tmp:rw,size=16m,noexec,nosuid', '--cidfile', str(cidfile),
                '--mount', f'type=bind,src={script},dst=/check,readonly',
                *image_options(check['id']), '--entrypoint', entry,
                check['image'], *args])
            identity = cidfile.read_text().strip()
            if not re.fullmatch(r'[a-f0-9]{64}', identity) or created.stdout.decode().strip() != identity:
                raise ValueError('Disposable container identity mismatch')
            result = run(['docker', 'start', '--attach', identity], timeout=60 if check['id'] == 'wallabag-private-library-native' else 30)
            write_private(evidence / (check['id'] + '.log'), result.stdout.decode() + result.stderr.decode())
            lines = result.stdout.decode().strip().splitlines()
            if not lines:
                raise ValueError('Native check produced no machine-readable result')
            value = json.loads(lines[-1])
            if not isinstance(value, dict):
                raise ValueError('Malformed native check result')
            if check['id'] == 'wallabag-otphp-native':
                passed = value.get('checks') == 14 and value.get('failed') == 0
            elif check['id'] == 'wallabag-private-library-native':
                passed = value.get('passed') is True and value.get('checks') == 26 and value.get('accounts') == 2
            else:
                passed = value.get('passed') is True and bool(value.get('checks'))
            if not passed:
                raise ValueError('Native behavioral assertions did not pass')
            return {'id': check['id'], 'component': check['component'], 'image': check['image'],
                'testSha256': check['testSha256'], 'status': 'passed', 'result': value,
                'scope': 'isolated native component; no real accounts, mail, user data or public provider calls',
                'deploymentPermission': False}
        finally:
            if cidfile.exists():
                identity = cidfile.read_text().strip()
                if not re.fullmatch(r'[a-f0-9]{64}', identity):
                    raise ValueError('Refusing cleanup of an unrecognized container identity')
                # Only the container this call created and its anonymous test
                # volumes. No existing container/name/data directory is targeted.
                run(['docker', 'rm', '--force', '--volumes', identity])


def verify_images(checks, evidence):
    results = []
    for check in checks:
        try:
            results.append(verify_image(check, evidence))
        except (OSError, RuntimeError, ValueError, KeyError) as error:
            write_private(evidence / (check['id'] + '.failure.log'), str(error) + '\n' +
                getattr(error, 'stdout', b'').decode(errors='replace') +
                getattr(error, 'stderr', b'').decode(errors='replace'))
            results.append({'id': check['id'], 'component': check['component'], 'status': 'failed', 'reason': str(error)})
    return results
