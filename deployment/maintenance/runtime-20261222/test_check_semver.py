# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import unittest
from check_semver import ADVISORY, check_delta, check_layer


class SemverPairs(unittest.TestCase):
    def setUp(self):
        path = 'app/node_modules/semver'
        self.pin = {
            'semver': {'/' + path: {'version': '7.8.5'}},
            'semverLayer': {'parentConfig': 'a', 'candidateConfig': 'b', 'addedLayer': 'y'}
        }
        self.before = dict(ImageID='a', DiffIDs=['x'], ImageConfig={'config': {'User': 'node'}})
        self.after = dict(self.before, ImageID='b', DiffIDs=['x', 'y'])
        self.row = dict(VulnerabilityID=ADVISORY, PkgName='semver', Type='node-pkg',
                        Severity='MEDIUM', InstalledVersion='7.8.5', PkgPath=path + '/package.json')

    def test_exact_delta(self):
        check_layer(self.pin, self.before, self.after)
        delta = dict(newlyDetected=[], noLongerDetected=[self.row])
        self.assertEqual(check_delta(self.pin, delta), 1)

    def test_wrong_config_or_layer(self):
        for change in (dict(ImageID='c'), dict(DiffIDs=['y', 'x']), dict(DiffIDs=['x', 'z', 'y']),
                       dict(ImageConfig={'config': {'User': 'root'}})):
            with self.subTest(change=change), self.assertRaises(ValueError):
                check_layer(self.pin, self.before, dict(self.after, **change))

    def test_extra_missing_or_changed_findings(self):
        for removed in ([], [self.row, self.row], [dict(self.row, Severity='LOW')],
                        [dict(self.row, PkgPath='other')], [dict(self.row, InstalledVersion='6.3.1')],
                        [dict(self.row, VulnerabilityID='another advisory')]):
            with self.subTest(removed=removed), self.assertRaises(ValueError):
                check_delta(self.pin, dict(newlyDetected=[], noLongerDetected=removed))
        with self.assertRaises(ValueError):
            check_delta(self.pin, dict(newlyDetected=[self.row], noLongerDetected=[self.row]))
