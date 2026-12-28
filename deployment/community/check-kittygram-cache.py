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


def check_visibility(redis, fetch, user, post):
    """Previous public data must yield to later local evidence of privacy."""
    key = 'ig:shortcode:Demo123'
    fallback = 'ig:stale_shortcode:Demo123'
    owner = 'ig:user:test'
    stale = json.dumps(dict(post=post, saved_at=int(time.time()) - 4050))
    assert redis('SET', 'kg:upstream:pause', '1', 'EX', '600') == 'OK'
    for mode in ('fresh', 'stale', 'post', 'author', 'absent-id'):
        redis('DEL', key, fallback, owner)
        assert redis('SET', fallback, stale, 'EX', '60') == 'OK'
        if mode in ('fresh', 'stale'):
            redis('SET', owner, json.dumps(dict(user, is_private=True)), 'EX', '90')
        if mode == 'absent-id':
            malformed = dict(post)
            del malformed['id']
            redis('SET', fallback, json.dumps(dict(post=malformed, saved_at=int(time.time()))), 'EX', '60')
        elif mode != 'stale':
            current = dict(post, is_private=mode == 'post',
                           user=dict(user, is_private=mode == 'author'))
            redis('SET', key, json.dumps(current), 'EX', '90')
        reply = fetch('/p/Demo123')
        assert 'Synthetic sample' not in reply, mode + ' disclosed the older content'
        if mode != 'absent-id':
            assert reply.startswith('HTTP/1.1 410') and 'kittygram.irelephant.net' not in reply
            assert redis('EXISTS', key, fallback) == '0'
        else:
            assert reply.startswith('HTTP/1.1 503')
        assert 'cache-control: private, no-store' in reply.lower()
    redis('DEL', key, fallback, owner)
    redis('SET', owner, json.dumps(dict(user, is_private=False)), 'EX', '90')
    redis('SET', fallback, stale, 'EX', '60')
    allowed = fetch('/reel/Demo123')
    assert 'Synthetic sample' in allowed and 'cached copy' in allowed
    assert 0 < int(redis('TTL', fallback)) <= 60
    assert 'cache-control: private, no-store' in allowed.lower()
    missing = fetch('/p/PauseOnly?marker=fictional')
    assert missing.startswith('HTTP/1.1 503')
    delay, = re.findall(r'(?im)^retry-after: ([0-9]+)\s*$', missing)
    assert 550 < int(delay) <= 600
    assert 'cache-control: private, no-store' in missing.lower()
    assert '<span lang="es">' in missing and '10 minutos' in missing
    assert 'kittygram.irelephant.net/p/PauseOnly"' in missing
    assert 'marker=fictional' not in missing
    assert not redis('GET', 'kg:upstream:budget')
    # A cached private account must withhold the timeline in HTML and Atom.
    profile = dict(user, display_name='Public fixture', followers=3, following=1, media_count=1)
    redis('SET', 'ig:timeline:test:latest', json.dumps(dict(items=[post])), 'EX', '90')
    redis('SET', owner, json.dumps(dict(profile, is_private=True)), 'EX', '90')
    private = fetch('/TeSt?view=timeline')
    assert private.startswith('HTTP/1.1 200') and 'Synthetic sample' not in private
    feed = fetch('/TeSt/atom.xml')
    assert feed.startswith('HTTP/1.1 410') and 'Synthetic sample' not in feed
    assert 'cache-control: private, no-store' in feed.lower()
    redis('SET', owner, json.dumps(dict(profile, is_private=False)), 'EX', '90')
    public = fetch('/test/atom.xml')
    assert public.startswith('HTTP/1.1 200') and 'Synthetic sample' in public
    assert 'application/atom+xml' in public and not redis('GET', 'kg:upstream:budget')
    redis('DEL', 'ig:timeline:test:latest', owner)


def run(image, cache_image, mode=None):
    if mode not in (None, '--admission', '--visibility'):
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
        if mode == '--visibility':
            env.append('ENABLE_ATOM=true')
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
        if mode == '--visibility':
            check_visibility(redis, fetch, user, post)
        if mode:
            check_admission(app, redis, fetch, user)
        print(json.dumps(dict(image=image, cache=cache_image, template=True, deferred=True,
                              cachedComments=True, stale=True, pause=True,
                              admission=bool(mode), visibility=mode == '--visibility', providerRequests=0)))
    finally:
        for cid in reversed(ids):
            subprocess.run(['docker', 'rm', '-f', cid], stdout=subprocess.DEVNULL, check=True)


if __name__ == '__main__':
    run(*sys.argv[1:])
