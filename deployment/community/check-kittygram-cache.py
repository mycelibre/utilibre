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


def run(image, cache_image):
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
        print(json.dumps(dict(image=image, cache=cache_image, template=True, deferred=True,
                              cachedComments=True, stale=True, pause=True, providerRequests=0)))
    finally:
        for cid in reversed(ids):
            subprocess.run(['docker', 'rm', '-f', cid], stdout=subprocess.DEVNULL, check=True)


if __name__ == '__main__':
    run(*sys.argv[1:])
