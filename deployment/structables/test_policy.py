"""Offline checks; no upstream requests, accounts or production mounts."""
import io
import json
import unittest
from urllib.error import URLError
from unittest.mock import patch
from flask import send_file
from structables import safe_http


class Response(io.BytesIO):
    headers = {}


class TransportTests(unittest.TestCase):
    def test_exact_upstream_hosts(self):
        safe_http.validate_url('https://content.instructables.com/F00/example.jpg')
        for url in ('http://www.instructables.com/', 'file:///etc/passwd',
                    'https://www.instructables.com.evil.invalid/',
                    'https://www.instructables.com@127.0.0.1/',
                    'https://cdn.instructables.com:444/', 'https://[::1]/',
                    'https://cdn.instructables.com/\\bad'):
            with self.subTest(url=url), self.assertRaises((ValueError, URLError)):
                safe_http.validate_url(url)

    def test_redirects_stop(self):
        with self.assertRaises(URLError):
            safe_http.NoRedirects().redirect_request(None, None, 302, '', {}, 'http://127.0.0.1/')

    def test_bounded_stream(self):
        with patch.object(safe_http, 'MAX_BYTES', 4):
            with safe_http.BoundedResponse(Response(b'abcd')) as r:
                self.assertEqual(r.read(), b'abcd')
            with safe_http.BoundedResponse(Response(b'abcde')) as r:
                self.assertEqual(r.read(3), b'abc')
                with self.assertRaises(URLError):
                    r.read(3)

    def test_headers_and_timeout(self):
        with patch.object(safe_http, 'build_opener') as op:
            op.return_value.open.return_value = Response(b'{}')
            self.assertEqual(safe_http.urlopen('https://www.instructables.com/', timeout=50).read(), b'{}')
            self.assertEqual(op.return_value.open.call_args.kwargs['timeout'], 10)


class WebTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Startup fetches fail closed; import never contacts an upstream here.
        with patch.object(safe_http, "build_opener", side_effect=URLError("offline fixture")) as fetch:
            import wsgi
        fetch.assert_not_called()
        cls.wsgi = wsgi
        cls.client = wsgi.app.test_client()

    def test_real_function_and_blocked_routes(self):
        self.assertEqual(self.client.get('/healthz').data, b'ok\n')
        self.assertEqual(self.client.post('/').status_code, 405)
        self.assertEqual(self.client.post('/search', json={'q': 'test'}).status_code, 400)
        self.assertEqual(self.client.get('/cron/').status_code, 404)
        self.assertEqual(self.client.get('/iframe/?url=https://example.org').status_code, 404)
        self.assertEqual(self.client.get('/proxy/?url=http://127.0.0.1/').status_code, 400)
        self.assertEqual(self.client.get('/utilibre-source/etc/passwd').status_code, 404)

    def test_capacity_includes_stream_and_releases_on_disconnect(self):
        slots = [self.wsgi.reader_slot(), self.wsgi.reader_slot()]
        self.assertTrue(all(slots))
        try:
            self.assertEqual(self.client.get('/healthz').data, b'ok\n')
            self.assertEqual(self.client.get('/cron/').status_code, 404)
            self.assertEqual(self.client.post('/search', json={}).status_code, 400)
            with patch('structables.routes.main.project_list') as search:
                busy = self.client.post('/search', data={'q': 'fixture'})
                self.assertEqual(busy.status_code, 503)
                self.assertEqual(busy.headers['Retry-After'], '5')
                self.assertEqual(busy.headers['Cache-Control'], 'no-store')
                search.assert_not_called()
            slots.pop().close()
            with patch('structables.routes.main.project_list', return_value=iter([b'a', b'b'])):
                stream = self.client.post('/search', data={'q': 'fixture'}, buffered=False)
                self.assertEqual(stream.status_code, 200)
                self.assertIsNone(self.wsgi.reader_slot())
                stream.close()
                self.assertEqual(self.client.post('/search', data={'q': 'fixture'}).status_code, 200)
        finally:
            for slot in slots:
                slot.close()

    def test_search_discovery_backs_off_and_recovers(self):
        from structables.utils import helpers
        from werkzeug.exceptions import ServiceUnavailable
        with patch.dict(self.wsgi.app.config, TYPESENSE_API_KEY=None), \
                patch.dict(self.wsgi.app.extensions, search_retry=0), \
                patch.object(helpers, 'monotonic', return_value=100) as now, \
                patch.object(helpers, 'get_typesense_api_key', side_effect=[None, 'fixture']) as fetch:
            for _ in range(2):
                with self.assertRaises(ServiceUnavailable):
                    helpers.search_key(self.wsgi.app)
            self.assertEqual(fetch.call_count, 1)
            now.return_value = 400
            self.assertEqual(helpers.search_key(self.wsgi.app), 'fixture')
            self.assertEqual(helpers.search_key(self.wsgi.app), 'fixture')
            self.assertEqual(fetch.call_count, 2)

    @staticmethod
    def article():
        return {
            'title': 'A paper project', 'author': {'screenName': 'Example'},
            'classifications': [{'title': 'Craft', 'name': 'craft',
                                 'channels': [{'title': 'Paper', 'name': 'paper'}]}],
            'views': 1, 'favorites': 0, 'supplies': '<p>One sheet</p>',
            'steps': [{'title': 'Fold', 'body': '<p>Fold paper.</p>', 'files': []}],
        }

    def test_repeat_article_does_not_mutate_cached_steps(self):
        article = self.article()
        with patch('structables.routes.main.get_cached_json', return_value=article):
            for _ in range(3):
                response = self.client.get('/Paper/')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data.count(b'One sheet'), 1)
        self.assertEqual(len(article['steps']), 1)

    def test_optional_media_fields_do_not_break_steps(self):
        article = self.article()
        article['steps'][0]['files'] = [
            {'image': True, 'name': 'Paper',
             'downloadUrl': 'https://content.instructables.com/F00/paper.png'},
            {'image': False, 'embedHtmlCode': '<span>No player</span>'},
        ]
        article['steps'].append({'title': 'Finish', 'body': 'Done'})
        with patch('structables.routes.main.get_cached_json', return_value=article):
            response = self.client.get('/Paper/')
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'/proxy/?url=', response.data)
        self.assertIn(b'Done', response.data)
        self.assertNotIn(b'<iframe', response.data)

    def test_warm_pages_under_load_and_expiry(self):
        from structables.utils import cache
        with patch.dict(self.wsgi.app.extensions, upstream_json_cache={}), \
                patch.object(cache, 'monotonic', return_value=100) as now, \
                patch.object(safe_http, 'build_opener') as opener:
            send = opener.return_value.open
            send.side_effect = [Response(json.dumps(self.article()).encode()),
                                Response(b'{"screenName": "PaperMaker"}')]
            cases = [('/Paper/', b'Fold paper.'), ('/member/PaperMaker/', b'PaperMaker')]
            for path, text in cases:
                self.assertIn(text, self.client.get(path).data)
            self.assertEqual(send.call_count, 2)
            with self.wsgi.reader_slot(), self.wsgi.reader_slot():
                now.return_value = 999
                for path, text in cases:
                    page = self.client.get(path)
                    self.assertEqual(page.status_code, 200)
                    self.assertIn(text, page.data)
                    self.assertEqual(page.headers['Cache-Control'], 'no-store')
                redirect = self.client.get('/craft/paper/')
                self.assertEqual(redirect.status_code, 307)
                self.assertEqual(redirect.location, '/craft/paper/projects/')
                self.assertEqual(self.client.get('/missing/channel/').status_code, 404)
                now.return_value = 1000
                for path in ('/Paper/', '/member/PaperMaker/', '/Other/'):
                    busy = self.client.get(path)
                    self.assertEqual(busy.status_code, 503)
                    self.assertEqual(busy.headers['Retry-After'], '5')
                    self.assertEqual(busy.headers['Cache-Control'], 'no-store')
            self.assertEqual(send.call_count, 2)

    def test_long_contention_backs_off_and_rearms(self):
        with patch.dict(self.wsgi.app.extensions, upstream_json_cache={}), \
                patch.object(self.wsgi, 'next_document_wait', 0), \
                patch.object(self.wsgi, 'monotonic', return_value=10) as clock, \
                patch.object(self.wsgi, 'sleep') as sleep, \
                patch.object(safe_http, 'build_opener') as opener, \
                self.wsgi.reader_slot(), self.wsgi.reader_slot():
            for at, waits in ((10, 5), (10.5, 5), (11, 10)):
                clock.return_value = at
                page = self.client.get('/Uncached/')
                self.assertEqual(page.status_code, 503)
                self.assertIn(b'five seconds', page.data)
                self.assertIn(b'cinco segundos', page.data)
                self.assertEqual(sleep.call_count, waits)
            opener.assert_not_called()

    def test_transport_refuses_ungated_fetch_when_busy(self):
        with self.wsgi.app.test_request_context('/healthz'), \
                self.wsgi.reader_slot(), self.wsgi.reader_slot(), \
                patch.object(safe_http, 'build_opener') as opener:
            from werkzeug.exceptions import HTTPException
            with self.assertRaises(HTTPException) as busy:
                safe_http.urlopen('https://www.instructables.com/')
            self.assertEqual(busy.exception.get_response().status_code, 503)
            opener.assert_not_called()

    def test_short_page_burst_and_disconnect(self):
        with patch.dict(self.wsgi.app.extensions, upstream_json_cache={}), \
                patch.object(safe_http, 'build_opener') as opener, \
                patch.object(self.wsgi, 'next_document_wait', 0), \
                self.wsgi.reader_slot(), self.wsgi.reader_slot() as second, \
                patch.object(self.wsgi, 'sleep', side_effect=lambda _: second.close()) as wait:
            send = opener.return_value.open
            send.return_value = Response(json.dumps(self.article()).encode())
            page = self.client.get('/Short-burst/', buffered=False)
            try:
                self.assertEqual(page.status_code, 200)
                wait.assert_called_once_with(0.02)
                send.assert_called_once()
                self.assertIsNone(self.wsgi.reader_slot())
            finally:
                page.close()
            with self.wsgi.reader_slot():
                self.assertIsNone(self.wsgi.reader_slot())

    def test_media_burst_and_early_close(self):
        body = Response(b'x' * 131072)
        body.headers = {'content-type': 'image/png'}
        first, second = self.wsgi.reader_slot(), self.wsgi.reader_slot()
        try:
            with patch.object(self.wsgi, 'sleep', side_effect=lambda _: first.close()) as wait, \
                    patch.dict(self.wsgi.app.config, CACHE_ENABLED=False), \
                    patch('structables.routes.proxy.urlopen', return_value=body) as fetch:
                media = self.client.get('/proxy/', query_string={
                    'url': 'https://content.instructables.com/F00/example.png'})
                self.assertEqual(media.status_code, 200)
                self.assertEqual(media.mimetype, 'image/png')
                self.assertEqual(media.headers['Content-Security-Policy'], "default-src 'none'; sandbox")
                wait.assert_called_once_with(0.02)
                fetch.assert_called_once()
                self.assertIsNone(self.wsgi.reader_slot())
                media.close()
                self.assertTrue(body.closed)
                with self.wsgi.reader_slot():
                    self.assertIsNone(self.wsgi.reader_slot())
        finally:
            first.close()
            second.close()

    def test_direct_projects_visit_refreshes_on_demand(self):
        with patch.object(self.wsgi, 'maybe_update_data') as refresh, \
                patch('structables.routes.category.project_list', return_value='ok'):
            self.assertEqual(self.client.get('/projects/', follow_redirects=True).data, b'ok')
            refresh.assert_called_once_with(self.wsgi.app)

    def test_article_sanitizing(self):
        result = str(self.wsgi.clean_html('<p>Keep instructions <strong>bold</strong></p><script>alert(1)</script><img src="https://tracker.invalid/pixel"><a href="javascript:alert(1)">link</a>'))
        self.assertIn('<strong>bold</strong>', result)
        self.assertNotIn('<script', result)
        self.assertNotIn('tracker.invalid', result)
        self.assertNotIn('javascript:', result)
        valid = '/proxy/?url=https%3A%2F%2Fcontent.instructables.com%2Ftest.jpg'
        self.assertIn('src=', str(self.wsgi.clean_html(f'<img src="{valid}" alt="Example">')))

    def test_headers(self):
        r = self.client.get('/healthz')
        self.assertEqual(r.headers['Referrer-Policy'], 'no-referrer')
        self.assertIn("frame-src 'none'", r.headers['Content-Security-Policy'])
        self.assertNotIn('Set-Cookie', r.headers)
        with patch.object(self.wsgi, 'send_from_directory',
                          side_effect=lambda *_args, **_kwargs: send_file(
                              io.BytesIO(b'archive'), download_name='source.tar.gz')):
            source = self.client.get('/utilibre-source/structables-utilibre.tar.gz')
        self.assertEqual(source.status_code, 200)
        self.assertEqual(source.data, b'archive')
        self.assertEqual(source.headers['Cache-Control'], 'no-store')

    def test_native_article_includes_none_embedtype_images(self):
        fixture = {
            'title': 'A paper project', 'author': {'screenName': 'Example'},
            'classifications': [{'title': 'Craft', 'name': 'craft',
                                 'channels': [{'title': 'Paper', 'name': 'paper'}]}],
            'views': 1, 'favorites': 0,
            'steps': [{'title': 'Fold', 'body': '<p>Fold paper.</p>',
                       'files': [{'image': True, 'embedType': 'NONE',
                                  'downloadUrl': 'https://content.instructables.com/F00/example.jpg',
                                  'name': 'Folded paper'}]}],
        }
        with patch('structables.routes.main.get_cached_json', return_value=fixture):
            response = self.client.get('/A-paper-project', follow_redirects=True)
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'/proxy/?url=', response.data)
        self.assertIn(b'Folded paper', response.data)

    def test_native_search_post_reaches_upstream_function(self):
        with patch('structables.routes.main.project_list', return_value='fixture results') as search:
            r = self.client.post('/search', data={'q': 'paper airplane'})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data, b'fixture results')
        search.assert_called_once()


if __name__ == '__main__':
    unittest.main()
