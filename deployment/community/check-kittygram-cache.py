# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run the real Kittygram templates and Valkey against fictional data on loopback."""
import json
import re
import secrets
import subprocess
import sys
import time


def docker(*args):
    return subprocess.check_output(['docker', *args], text=True, timeout=40).strip()


def check_admission(app, redis, fetch, user):
    profile = dict(user, display_name='Public fixture', is_private=False,
                   followers=3, following=1, media_count=1)
    grid = dict(items=[dict(shortcode='Grid1', caption='Public <script>test</script>',
                            thumbnail=user['profile_picture'])])
    assert redis('SET', 'ig:user:test', json.dumps(profile), 'EX', '90') == 'OK'
    assert redis('SET', 'ig:grid:all:test:latest', json.dumps(grid), 'EX', '90') == 'OK'
    page = fetch('/test')
    assert page.startswith('HTTP/1.1 200') and 'Public &lt;script&gt;' in page
    assert '<script>test</script>' not in page
    profile['is_private'] = True
    redis('SET', 'ig:user:test', json.dumps(profile), 'EX', '90')
    private = fetch('/test')
    assert private.startswith('HTTP/1.1 200') and 'Grid1' not in private and 'Public &lt;' not in private
    assert fetch('/test?after=invalid').startswith('HTTP/1.1 404')
    assert fetch('/missing/reels?view=timeline').startswith('HTTP/1.1 503')
    assert not redis('GET', 'kg:upstream:budget')

    # Run the candidate's actual atomic scripts against this disposable cache.
    code = docker('exec', app, 'cat', '/app/lib/upstream_guard.lua')
    scripts = dict(re.findall(r'local (\w+) = \[\[(.*?)\]\]', code, re.S))
    assert redis('EVAL', scripts['admit'], '0').splitlines()[0] == '0'
    redis('DEL', 'kg:upstream:pause')
    assert redis('EVAL', scripts['reject'], '0', '3601') == '3601'
    redis('DEL', 'kg:upstream:pause')  # Simulate the end of the fixture pause.
    assert redis('EVAL', scripts['admit'], '0').splitlines() == ['1', '0', 'allowed']
    denied = redis('EVAL', scripts['admit'], '0').splitlines()
    assert denied[0] == '0' and 0 < int(denied[1]) <= 30 and denied[2] == 'cooldown'
    assert fetch('/p/AnotherMiss').startswith('HTTP/1.1 503')
    assert redis('GET', 'kg:upstream:budget') == '1'
    assert redis('EVAL', scripts['reset'], '0') == '1'
    assert redis('EXISTS', 'kg:upstream:trial', 'kg:upstream:strikes') == '0'
    assert redis('EVAL', scripts['admit'], '0').splitlines()[0] == '1'


def run(image, cache_image, mode=None):
    if mode not in (None, '--admission'):
        raise ValueError('Unknown test selection')
    if not __debug__ or not all(re.fullmatch(r'sha256:[0-9a-f]{64}', i) for i in [image, cache_image]):
        raise ValueError('Run with assertions enabled and two exact local image IDs')
    ids = []
    common = ['run', '--pull=never', '-d', '--read-only', '--log-driver', 'none',
              '--security-opt', 'no-new-privileges', '--cap-drop', 'ALL', '--cpus', '1',
              '--memory', '384m', '--pids-limit', '128', '--tmpfs', '/tmp:size=32m,mode=1777']
    try:
        cache = docker(*common, '--network', 'none', '--user', '999:999', cache_image,
                       'valkey-server', '--save', '', '--appendonly', 'no', '--maxmemory', '16mb')
        ids.append(cache)
        pid = docker('inspect', '-f', '{{.State.Pid}}', cache)
        assert int(pid) > 1

        def redis(*args):
            return docker('exec', cache, 'valkey-cli', '--raw', *args)

        def fetch(path):
            assert docker('inspect', '-f', '{{.State.Pid}} {{.HostConfig.NetworkMode}}', cache) == pid + ' none'
            return subprocess.check_output(
                ['nsenter', '-t', pid, '-n', 'curl', '-q', '--noproxy', '*', '-si', '--max-time', '5',
                 '-A', 'Utilibre-isolated-fixture', '-H', 'Host: gram.utilibre.org',
                 'http://127.0.0.1:8080' + path], text=True, timeout=8)

        env = ['PORT=8080', 'CODE_CACHE=on', 'NUM_WORKERS=1', 'REDIS_HOST=127.0.0.1',
               'REDIS_PORT=6379', 'DISABLE_LOGGING=true', 'ALLOW_JSON=false', 'REQUIRE_API_TOKEN=true',
               'RESOLVER=127.0.0.1', 'SECRET=' + secrets.token_hex(48)]
        app = docker(*common, '--network', 'container:' + cache, '--user', '65534:65534',
                     '--tmpfs', '/app/logs:size=4m,uid=65534,gid=65534',
                     '--tmpfs', '/data:size=64m,uid=65534,gid=65534',
                     *[v for pair in (('-e', s) for s in env) for v in pair], image)
        ids.append(app)
        for _ in range(50):
            try:
                if fetch('/').startswith('HTTP/1.1 200'):
                    break
            except subprocess.CalledProcessError:
                pass
            time.sleep(.25)
        else:
            raise RuntimeError('Kittygram did not start')
        user = dict(id='123', username='test', profile_picture='https://scontent.cdninstagram.com/example.jpg')
        post = dict(id='500', shortcode='Demo123', timestamp=int(time.time()), user=user, likes=3,
                    image_url=user['profile_picture'], caption='Synthetic sample', comment_count=1)
        key = 'ig:shortcode:Demo123'
        assert redis('SET', key, json.dumps(post), 'EX', '90') == 'OK'
        page = fetch('/p/Demo123')
        assert page.startswith('HTTP/1.1 200') and 'Synthetic sample' in page and '?comments=1' in page
        assert not redis('GET', 'kg:upstream:budget')
        assert redis('SET', 'kg:upstream:pause', '1', 'EX', '600') == 'OK'
        comments = json.dumps(dict(items=[]))
        assert redis('SET', 'ig:comments:500:initial', comments, 'EX', '90') == 'OK'
        for path in ['/p/Demo123', '/p/Demo123?comments=1']:
            page = fetch(path)
            assert 'Synthetic sample' in page and '?comments=1' not in page
        redis('DEL', key)
        stale = json.dumps(dict(post=post, saved_at=int(time.time()) - 4000))
        assert redis('SET', 'ig:stale_shortcode:Demo123', stale, 'EX', '60') == 'OK'
        page = fetch('/p/Demo123')
        assert 'Synthetic sample' in page and 'cached copy' in page
        page = fetch('/p/Missing123')
        assert page.startswith('HTTP/1.1 503') and 'retry-after:' in page.lower()
        assert not redis('GET', 'kg:upstream:budget')
        if mode:
            check_admission(app, redis, fetch, user)
        print(json.dumps(dict(image=image, cache=cache_image, template=True, deferred=True,
                              cachedComments=True, stale=True, pause=True,
                              admission=bool(mode), providerRequests=0)))
    finally:
        for cid in reversed(ids):
            subprocess.run(['docker', 'rm', '-f', cid], stdout=subprocess.DEVNULL, check=True)


if __name__ == '__main__':
    run(*sys.argv[1:])
