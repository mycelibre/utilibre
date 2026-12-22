# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run with python3 -B deployment/community/ntfy-notice/test_notice.py."""
import datetime
from pathlib import Path
import unittest

import install
from package import package


class NoticeTest(unittest.TestCase):
    def setUp(self):
        self.example = (Path(__file__).parent.parent / 'Caddyfile.community').read_text()

    def test_scoped_reversible_change(self):
        changed = install.patch(self.example, install.DIR)
        self.assertIn('method GET HEAD\n        path /config.js\n', changed)
        end = datetime.datetime(2026, 12, 23, 8, 10, tzinfo=datetime.timezone.utc)
        self.assertEqual(install.END, int(end.timestamp()))
        self.assertIn('int({time.now.unix}) < ' + str(install.END), changed)
        self.assertEqual(changed.replace(install.block(install.DIR), ''), self.example)
        self.assertEqual(install.patch(changed, install.DIR, remove=True), self.example)
        for ambiguous in ['', self.example * 2, changed]:
            with self.assertRaises(SystemExit):
                install.patch(ambiguous, install.DIR)
        with self.assertRaises(SystemExit):
            install.patch(changed.replace('method GET HEAD', 'method GET'), install.DIR, remove=True)

    def test_package_has_shared_browser_code(self):
        body = package()
        compile(body, 'ntfy-notice.py', 'exec')
        self.assertIn('Intl.DateTimeFormat', body)
        self.assertIn('2026-12-23T08:10:00Z', body)
        self.assertIn('tu hora local', body)
        self.assertIn('your local time', body)
        self.assertNotIn('SCRIPT = None', body)
        self.assertNotIn('Guatemala', body)


if __name__ == '__main__':
    unittest.main()
