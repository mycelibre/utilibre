# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import os
import unittest
from unittest.mock import patch

import check_loaded_fts5 as check


class RuntimeTests(unittest.TestCase):
    def setUp(self):
        self.line = 'abcd-ef12 r-xp 00001000 00:13f 42 ' + str(check.PROVIDER)
        self.device = os.makedev(0, 319)

    def test_multiple_segments_are_one_mapping(self):
        self.assertTrue(check.mapped([self.line, self.line], self.device, 42))
        self.assertFalse(check.mapped(['no SQLite'], self.device, 42))

    def test_idle_service_is_distinct_from_loaded(self):
        self.assertEqual(len(check.READERS), 4)
        self.assertTrue(check.READERS.keys().isdisjoint(check.APPLICATIONS))
        for name in [*check.READERS, 'utilibre-pack-forms-app-1']:
            self.assertEqual(check.mapping_status(name, 0), 'installed-only')
            self.assertEqual(check.mapping_status(name, 1), 'mapped')
        for name in ['utilibre-trip-app-1', 'utilibre-family-chess-app-1',
                     'utilibre-beaverhabits-app-1', 'unsupported']:
            with self.assertRaises(ValueError):
                check.mapping_status(name, 0)

    @patch('check_loaded_fts5.docker')
    def test_reader_rejects_another_reader_image(self, docker):
        one, two, *_ = check.READERS
        docker.return_value = check.json.dumps([{'Name': '/' + one, 'Image': 'sha256:' + check.IMAGES[two]}])
        with self.assertRaisesRegex(ValueError, 'Unexpected image'):
            check.snapshot(one)
        docker.assert_called_once()

    def test_reject_foreign_and_stale_mappings(self):
        for other in [self.line + ' (deleted)', self.line.replace('42', '43'),
                      self.line.replace('13f', '12f'), self.line.replace('/usr/', '/app/'),
                      self.line.replace('3.54.1', '3.53.0'), 'libsqlite3.so']:
            with self.subTest(other=other), self.assertRaises(ValueError):
                check.mapped([self.line, other], self.device, 42)

    def test_package_identity(self):
        status = ('Package: libsqlite3-0\nStatus: install ok installed\n'
                  'Architecture: amd64\nVersion: ' + check.VERSION)
        check.verify_package(status)
        for bad in ['', status + '\n\n' + status, status.replace('amd64', 'arm64'),
                    status.replace('installed', 'unpacked'), status.replace('+utilibre1', ''),
                    status + '\nVersion: ' + check.VERSION]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                check.verify_package(bad)

    @patch('check_loaded_fts5.docker')
    def test_no_inspection_of_mounted_override(self, docker):
        name = next(iter(check.IMAGES))
        record = dict(Name='/' + name, Image='sha256:' + check.IMAGES[name],
                      State=dict(Status='running', Pid=123), HostConfig=dict(ReadonlyRootfs=True))
        for dest in ['/', '/usr/lib', str(check.PROVIDER), '/var/lib/dpkg']:
            docker.return_value = check.json.dumps([dict(record, Mounts=[dict(Destination=dest)])])
            with self.assertRaises(ValueError):
                check.snapshot(name)


if __name__ == '__main__':
    unittest.main()
