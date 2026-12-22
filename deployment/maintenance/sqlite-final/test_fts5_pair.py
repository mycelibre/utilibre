# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import unittest

from check_fts5_pair import ADVISORIES, check_version_delta


class Fts5Delta(unittest.TestCase):
    def setUp(self):
        old = [dict(Type='debian', PkgName='libsqlite3-0', InstalledVersion='3.54.1-2',
                    VulnerabilityID=code, Severity='HIGH') for code in sorted(ADVISORIES)]
        self.old = old + [old[0].copy()]
        self.new = [dict(row, InstalledVersion='3.54.1-2+utilibre1') for row in self.old]

    def check(self):
        return check_version_delta(dict(noLongerDetected=self.old, newlyDetected=self.new))

    def test_duplicates_preserved(self):
        self.new.reverse()
        self.assertEqual(self.check(), 3)
        self.new.pop()
        with self.assertRaises(ValueError):
            self.check()

    def test_reject_unexpected_changes(self):
        for key in ('Type', 'InstalledVersion', 'PkgName', 'Severity', 'VulnerabilityID'):
            with self.subTest(key=key):
                original = self.new[0][key]
                self.new[0][key] = 'unexpected'
                with self.assertRaises(ValueError):
                    self.check()
                self.new[0][key] = original

    def test_partial_or_empty_report(self):
        for n in (1, 0):
            self.old, self.new = self.old[:n], self.new[:n]
            with self.assertRaises(ValueError):
                self.check()

    def test_unrelated_package_in_both_reports(self):
        self.old[0]['PkgName'] = self.new[0]['PkgName'] = 'another'
        with self.assertRaises(ValueError):
            self.check()


if __name__ == '__main__':
    unittest.main()
