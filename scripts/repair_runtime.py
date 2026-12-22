"""Bounded local execution helpers. Execution control, NOT an upstream sandbox."""
import hashlib
from functools import partial
import os
from pathlib import Path
import resource
import signal
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 8 * 1024**2


class CommandFailure(RuntimeError):
    """Raw bounded evidence is private, never interpolated into exception text."""
    def __init__(self, message, stdout=b'', stderr=b''):
        super().__init__(message)
        self.stdout, self.stderr = stdout, stderr


def clean_env(extra=None):
    env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin'), 'HOME': '/nonexistent',
           'LANG': 'C.UTF-8', 'LC_ALL': 'C.UTF-8', 'PYTHONDONTWRITEBYTECODE': '1',
           'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null',
           'GIT_TERMINAL_PROMPT': '0', 'GIT_ALLOW_PROTOCOL': 'file',
           'GIT_NO_REPLACE_OBJECTS': '1', 'GIT_OPTIONAL_LOCKS': '0'}
    env.update(extra or {})
    return env


def limits(file_limit=LIMIT):
    resource.setrlimit(resource.RLIMIT_FSIZE, (file_limit, file_limit))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_CPU, (120, 120))


def run(args, *, cwd=ROOT, env=None, timeout=30, input_bytes=None, accepted=(0,), file_limit=LIMIT,
        large_image_scan=False):
    """Fixed reviewed commands only. Bound both streams; kill group on timeout."""
    if input_bytes is not None and len(input_bytes) > LIMIT:
        raise ValueError('Input exceeded execution bound')
    if type(file_limit) is not int or not 0 < file_limit <= 256 * 1024**2:
        raise ValueError('Invalid child file limit')
    if large_image_scan:
        # A large pinned export can include Chromium. Keep the stream cap,
        # CPU limit and all non-scanner child limits unchanged.
        if (file_limit != 256 * 1024**2 or '--unshare-all' not in args or
                '--offline-scan' not in args or '/scanner' not in args or
                list(args[-2:]) != ['--input', '/input/artifact.tar']):
            raise ValueError('Expected an isolated image scanner')
        file_limit = 320 * 1024**2
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        try:
            child = subprocess.Popen(args, cwd=cwd, env=clean_env(env),
                stdin=subprocess.PIPE if input_bytes is not None else subprocess.DEVNULL,
                stdout=out, stderr=err, start_new_session=True, preexec_fn=partial(limits, file_limit))
        except OSError as error:
            raise RuntimeError(f'{Path(args[0]).name} unavailable') from error
        try:
            child.communicate(input_bytes, timeout=timeout)
        except subprocess.TimeoutExpired as error:
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.communicate()
            out.seek(0)
            err.seek(0)
            raise CommandFailure(f'{Path(args[0]).name} timed out', out.read(LIMIT), err.read(LIMIT)) from error
        if out.tell() >= LIMIT or err.tell() >= LIMIT:
            out.seek(0)
            err.seek(0)
            raise CommandFailure('Command output exceeded execution bound', out.read(LIMIT), err.read(LIMIT))
        out.seek(0)
        err.seek(0)
        result = subprocess.CompletedProcess(args, child.returncode, out.read(LIMIT), err.read(LIMIT))
        if child.returncode not in accepted:
            raise CommandFailure(f'{Path(args[0]).name} returned {child.returncode}; private output withheld',
                                 result.stdout, result.stderr)
        return result


def sha256(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024**2), b''):
            h.update(chunk)
    return h.hexdigest()


def repo_file(value):
    if not isinstance(value, str) or not value or '\\' in value:
        raise ValueError('Invalid repository path')
    relative = Path(value)
    if relative.is_absolute() or any(p in ('', '.', '..') for p in value.split('/')):
        raise ValueError('Invalid repository path')
    path = ROOT / relative
    if path.resolve() != path or not path.is_file():
        raise ValueError('Missing or linked repository input')
    return path


def private_output(path):
    """New outside-source directory only. Never overwrite previous evidence."""
    target = Path(path).absolute()
    if target.resolve() != target or ROOT == target or ROOT in target.parents:
        raise ValueError('Output must be outside sources and not a symlink')
    target.mkdir(mode=0o700, parents=False, exist_ok=False)
    return target


def write_private(path, text):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(text)
