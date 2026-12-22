# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import copy
import json
from pathlib import Path
import unittest

from check_fts5_pair import ADVISORIES, PARENTS, check_version_delta, staged_versions


class Fts5Delta(unittest.TestCase):
    def setUp(self):
        old = [dict(Type='debian', PkgName='libsqlite3-0', InstalledVersion='3.54.1-2',
                    VulnerabilityID=code, Severity='HIGH') for code in sorted(ADVISORIES)]
        self.old = old + [old[0].copy()]
        self.new = [dict(row, InstalledVersion='3.54.1-2+utilibre1') for row in self.old]

    def check(self):
        return check_version_delta(dict(noLongerDetected=self.old, newlyDetected=self.new))

    def test_empty_change_needs_a_package(self):
        with self.assertRaises(ValueError):
            check_version_delta(dict(noLongerDetected=[], newlyDetected=[]), {})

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


class StagedPairs(unittest.TestCase):
    def setUp(self):
        self.inventory = json.loads(Path(__file__).with_name('inputs.json').read_text())
        self.role = 'turn-option-turn'
        self.pin = self.inventory['images'][self.role]
        self.old = dict(ImageID=self.pin['parentConfig'], DiffIDs=['base'],
                        ImageConfig={'config': {'User': self.pin['user']}})
        self.new = copy.deepcopy(self.old)
        self.new.update(ImageID=self.pin['candidateConfig'],
                        DiffIDs=['base', *self.pin['addedLayers']])

    def check(self):
        return staged_versions(self.role, self.old, self.new, self.inventory)

    def test_all_staged_roles_have_distinct_pins_and_complete_profiles(self):
        images = self.inventory['images']
        self.assertTrue(PARENTS.keys().isdisjoint(images))
        for field in ('parentConfig', 'candidateConfig', 'parentImage', 'candidateImage'):
            self.assertEqual(len({pin[field] for pin in images.values()}), len(images))
        for role, pin in images.items():
            with self.subTest(role=role):
                old = dict(ImageID=pin['parentConfig'], DiffIDs=['base'],
                           ImageConfig={'config': {'User': pin['user']}})
                new = dict(old, ImageID=pin['candidateConfig'], DiffIDs=['base', *pin['addedLayers']])
                versions = staged_versions(role, old, new, self.inventory)
                self.assertEqual('sqlite3' in versions, role == 'community-uptime-kuma')
                for before, after in versions.values():
                    self.assertNotEqual(before, after)

    def test_wrong_archive_or_incompatible_shell(self):
        self.pin['profiles'] = ['trixie', 'cli']
        with self.assertRaises(ValueError):
            self.check()
        self.pin['profiles'] = ['bookworm']
        self.inventory['profiles']['bookworm']['archive'] = 'libsqlite3-0_wrong_amd64.deb'
        with self.assertRaises(ValueError):
            self.check()

    def test_exact_layer_order_and_config(self):
        self.assertEqual(len(self.pin['addedLayers']), 3)
        self.assertEqual(self.check(), {'libsqlite3-0': ('3.54.1-2~deb13+utilibre1',
                                                        '3.54.1-2~deb13+utilibre2')})
        for mismatch in [dict(ImageID='unexpected'),
                         dict(DiffIDs=['base', *reversed(self.pin['addedLayers'])]),
                         dict(DiffIDs=self.new['DiffIDs'][:-1]),
                         dict(ImageConfig={'config': {'User': 'root'}})]:
            with self.subTest(mismatch=mismatch), self.assertRaises(ValueError):
                staged_versions(self.role, self.old, {**self.new, **mismatch}, self.inventory)

    def test_requires_exact_parent_and_no_release_authority(self):
        self.old['ImageID'] = 'another-parent'
        with self.assertRaises(ValueError):
            self.check()
        self.old['ImageID'] = self.pin['parentConfig']
        self.inventory['authorizesRelease'] = True
        with self.assertRaises(ValueError):
            self.check()

    def test_missing_library_or_duplicate(self):
        for profiles in ([], ['cli'], ['debian', 'bookworm']):
            self.pin['profiles'] = profiles
            with self.assertRaises(ValueError):
                self.check()

    def test_cli_and_library_need_separate_coverage(self):
        self.pin['profiles'] = ['bookworm', 'cli']
        versions = self.check()
        rows = [dict(Type='debian', PkgName=pkg, InstalledVersion=versions[pkg][0],
                     Severity='HIGH', VulnerabilityID=code)
                for pkg in versions for code in sorted(ADVISORIES)]
        changed = [dict(r, InstalledVersion=versions[r['PkgName']][1]) for r in rows]
        delta = dict(noLongerDetected=rows, newlyDetected=changed)
        self.assertEqual(check_version_delta(delta, versions), 4)
        rows.pop()
        changed.pop()
        with self.assertRaises(ValueError):
            check_version_delta(delta, versions)


if __name__ == '__main__':
    unittest.main()
