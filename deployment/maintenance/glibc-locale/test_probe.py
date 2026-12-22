# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import probe


class RuntimeTests(unittest.TestCase):
    def test_require_read_only(self):
        obj = dict(Id='a', Image='b', State=dict(Running=True, Paused=False, Pid=5, StartedAt='now'),
                   Config=dict(Env=[]), Mounts=[], HostConfig=dict(ReadonlyRootfs=True,
                   PidMode='', Privileged=False, CapAdd=None))
        self.assertEqual(probe.configuration(obj), ('a', 'b', 'now', 5))
        for override in [dict(ReadonlyRootfs=False), dict(PidMode='host'), dict(Privileged=True),
                         dict(CapAdd=['SYS_ADMIN']), dict(Tmpfs={'/usr/lib/locale': 'rw'})]:
            with self.assertRaises(ValueError):
                probe.configuration({**obj, 'HostConfig': {**obj['HostConfig'], **override}})

    def test_alternate_locale_environment(self):
        probe.check_environment([b'LANG=C.UTF-8', b'LC_ALL=POSIX', b'LC_CTYPE=en_US.utf8'])
        for key in ['LOCPATH', 'GCONV_PATH', 'I18NPATH', 'LOCALE_ARCHIVE', 'LC_CTYPE', 'LANG', 'LC_ALL']:
            with self.assertRaises(ValueError):
                probe.check_environment([f'{key}=yi_US.CP1255'.encode()])

    def test_protected_mounts(self):
        for mount in ['/usr/src/app/data', '/usr/sbin/docker-init', '/var/lib/storage']:
            probe.check_mount(mount)
        for mount in ['/', '/usr', '/usr/lib', '/lib64', '/usr/share', '/usr/share/i18n',
                      '/usr/lib/locale', '/usr/lib/x86_64-linux-gnu/gconv', '/app/../lib', 'lib']:
            with self.assertRaises(ValueError):
                probe.check_mount(mount)

    def test_unknown_locale_and_archive(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            self.assertEqual(probe.catalogue(root), 'builtin')
            folder = root / 'usr/lib/locale'
            folder.mkdir(parents=True)
            for name in ['locale-archive', 'yi_US', 'C.utf8']:
                (folder / name).symlink_to('missing')
                with self.assertRaises(ValueError):
                    probe.catalogue(root)
                (folder / name).unlink()
            (folder / 'C.utf8').mkdir()
            (folder / 'C.utf8/LC_CTYPE').write_bytes(b'unknown data')
            with self.assertRaises(ValueError):
                probe.catalogue(root)

    def test_failed_probe_and_changed_container(self):
        with patch.object(probe, 'inspect', side_effect=[{'test':1}, {'test':2}]), \
             patch.object(probe, 'measure', return_value={'image':'a'}), \
             patch.object(probe, 'configuration', side_effect=lambda n:n):
            self.assertEqual(probe.observe(['test']), {})
        with patch.object(probe, 'inspect', return_value={'test':1}), \
             patch.object(probe, 'measure', side_effect=PermissionError()):
            self.assertEqual(probe.observe(['test']), {})


if __name__ == '__main__':
    unittest.main()
