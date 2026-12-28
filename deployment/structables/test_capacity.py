# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run only inside an isolated candidate with its real Gunicorn arguments."""
import http.client
import io
import subprocess
import sys
import time
from unittest.mock import patch
from urllib.error import URLError


if __name__ != '__main__':
    from structables import safe_http
    with patch.object(safe_http, 'build_opener', side_effect=URLError('offline')):
        from wsgi import app

    @app.get('/fixture')
    def slow_reader():
        def chunks():
            yield b'start'
            time.sleep(4)
            yield b'finish'
        return app.response_class(chunks(), mimetype='text/plain')

    # Prime each worker's real cache outside a request. Worker startup
    # must not compete with the two streams for a reader slot.
    from structables.utils.cache import get_cached_json
    with patch.object(safe_http, 'build_opener') as opener:
        body = io.BytesIO(b'{"screenName": "PaperMaker"}')
        body.headers = {}
        opener.return_value.open.return_value = body
        key = 'https://www.instructables.com/json-api/showAuthorModel?screenName=PaperMaker'
        assert get_cached_json(app, key)['screenName'] == 'PaperMaker'
        opener.return_value.open.assert_called_once()
    patch.object(safe_http, 'build_opener', side_effect=AssertionError('unexpected fetch')).start()


def get(path, timeout=2):
    conn = http.client.HTTPConnection('127.0.0.1', 8002, timeout=timeout)
    try:
        conn.request('GET', path)
        return conn.getresponse()
    finally:
        conn.close()


def exercise():
    for _ in range(60):
        try:
            with get('/healthz', 12) as response:
                assert response.read() == b'ok\n'
            break
        except ConnectionRefusedError:
            time.sleep(.1)
    else:
        raise RuntimeError('No local listener')

    with get('/fixture', 7) as first, get('/fixture', 7) as second:
        for response in (first, second):
            assert response.status == 200 and response.read(5) == b'start'
        with get('/healthz', 3) as response:
            assert response.status == 200 and response.read() == b'ok\n'
        with get('/fixture') as response:
            assert response.status == 503 and response.getheader('Retry-After') == '5'
            assert response.getheader('Cache-Control') == 'no-store'
        with get('/member/PaperMaker/') as response:
            assert response.status == 200 and b'PaperMaker' in response.read()
        with get('/Uncached/') as response:
            assert response.status == 503 and response.getheader('Retry-After') == '5'
        with get('/healthz') as response:
            assert response.status == 200 and response.read() == b'ok\n'
        assert first.read() == second.read() == b'finish'
    with get('/fixture', 7) as response:
        assert response.status == 200 and response.read() == b'startfinish'
    print('Two streaming readers, warm profile, local health, overload and recovery passed.')


if __name__ == '__main__':
    if not __debug__ or sys.argv[1] != 'gunicorn' or sys.argv[-1] != 'wsgi:app':
        raise ValueError('Pass the exact container command with Python assertions enabled')
    process = subprocess.Popen([*sys.argv[1:-1], 'test_capacity:app'])
    try:
        exercise()
    finally:
        process.terminate()
        process.wait(timeout=12)
