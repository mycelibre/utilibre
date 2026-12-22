# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import unittest
from unittest.mock import patch

import ready


OPEN = 'header\n0: 00000000:1F40 00000000:0000 0A\n'


class ReadyTests(unittest.TestCase):
    def test_listener(self):
        self.assertTrue(ready.listening(OPEN))
        self.assertTrue(ready.listening(OPEN.replace('00000000:1F40', '0100007F:1F40')))
        for other in ['00000000:1F41', '0200007F:1F40', 'junk']:
            self.assertFalse(ready.listening(OPEN.replace('00000000:1F40', other)))
        self.assertFalse(ready.listening(OPEN.replace(' 0A', ' 01')))

    @patch('ready.HTTPConnection')
    @patch('ready.Path.read_text', return_value='')
    @patch('ready.monotonic', side_effect=[0, 16])
    def test_timeout_without_request(self, clock, read, connect):
        self.assertFalse(ready.ready())
        connect.assert_not_called()

    @patch('ready.sleep')
    @patch('ready.Path.read_text')
    @patch('ready.HTTPConnection')
    def test_single_request_no_redirects_or_retries(self, connect, read, sleep):
        for status in (200, 307, 503):
            with self.subTest(status=status):
                connect.reset_mock()
                read.side_effect = ['', OPEN]
                conn = connect.return_value
                conn.getresponse.return_value.__enter__.return_value.status = status
                self.assertEqual(ready.ready(), status == 200)
                connect.assert_called_once_with('127.0.0.1', 8000, timeout=4)
                conn.request.assert_called_once_with('GET', '/')
                conn.close.assert_called_once_with()


if __name__ == '__main__':
    unittest.main()
