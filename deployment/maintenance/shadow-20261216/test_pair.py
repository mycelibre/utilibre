# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Offline regression checks for the two-package advisory comparison."""
from copy import deepcopy
import json
import unittest

from check_pair import check_delta, check_images
from prepare import HERE


class AdvisoryPair(unittest.TestCase):
    def setUp(self):
        self.packages = {name: {"version": "2"} for name in ("login", "passwd")}
        fixed = [{"Type": "ubuntu", "VulnerabilityID": "CVE-2026-150246",
                  "InstalledVersion": "1", "FixedVersion": "2", "Severity": "HIGH",
                  "PkgName": name} for name in self.packages]
        old = {**fixed[0], "VulnerabilityID": "CVE-2024-56433", "Severity": "LOW", "FixedVersion": None}
        new = {**old, "InstalledVersion": "2"}
        self.delta = {"noLongerDetected": [*fixed, old, old], "newlyDetected": [new, new]}

    def check(self, delta):
        return check_delta(delta, "noble", "1", self.packages)

    def test_dhi_requires_exact_vendor_build_and_debian_advisory(self):
        packages = json.loads((HERE / "spec.json").read_bytes())["suites"]["trixie-dhi"]["packages"]
        old = "1:4.17.4-2+dhi1"
        fixed = [{**self.delta['noLongerDetected'][0], "Type": "debian", "PkgName": name,
                  "InstalledVersion": old, "FixedVersion": "1:4.17.5-0+deb13u1"} for name in packages]
        delta = {"noLongerDetected": fixed, "newlyDetected": []}
        self.assertEqual(check_delta(delta, "trixie-dhi", old, packages)["removedAdvisoryMatches"], 2)
        for field in ("version", "sha256", "filename"):
            altered = deepcopy(packages)
            altered["passwd"][field] += "1"
            with self.assertRaises(ValueError):
                check_delta(delta, "trixie-dhi", old, altered)
        fixed[0]["FixedVersion"] += "+dhi0"
        with self.assertRaises(ValueError):
            check_delta(delta, "trixie-dhi", old, packages)

    def test_duplicates_keep_multiplicity(self):
        self.assertEqual(self.check(self.delta), {"removedAdvisoryMatches": 2, "continuingVersionChanges": 2})
        self.delta["newlyDetected"].pop()
        with self.assertRaises(ValueError):
            self.check(self.delta)

    def test_other_advisory_or_scope_changes_reject(self):
        for field in ("Severity", "InstalledVersion", "FixedVersion", "VulnerabilityID", "Type",
                      "PkgName", "Target", "PkgPath"):
            for side in self.delta:
                with self.subTest(field=field, side=side), self.assertRaises(ValueError):
                    delta = deepcopy(self.delta)
                    delta[side][-1] = {**delta[side][-1], field: "unexpected"}
                    self.check(delta)

    def test_requires_both_exact_matches(self):
        for field in ("Severity", "FixedVersion", "VulnerabilityID", "Type", "InstalledVersion", "PkgName"):
            with self.subTest(field=field), self.assertRaises(ValueError):
                delta = deepcopy(self.delta)
                delta["noLongerDetected"][0][field] = "unexpected"
                self.check(delta)
        with self.assertRaises(ValueError):
            check_delta(self.delta, "bookworm", "1", self.packages)

    def test_runtime_contract(self):
        def image(name, layers):
            return {"ImageID": "sha256:" + name * 64, "DiffIDs": layers,
                    "ImageConfig": {"os": "linux", "architecture": "amd64", "config": {"User": "test"},
                                    "rootfs": {"diff_ids": list(layers)}}}

        old, new = image("a", ["one"]), image("b", ["one", "two"])
        check_images(old, new, old["ImageID"], "test")
        for extra in ([], ["two", "three"]):
            with self.assertRaises(ValueError):
                check_images(old, image("c", ["one", *extra]), old["ImageID"], "test")
        with self.assertRaises(ValueError):
            check_images(old, new, new["ImageID"], "test")
        new["ImageConfig"]["config"]["Entrypoint"] = ["other"]
        with self.assertRaises(ValueError):
            check_images(old, new, old["ImageID"], "test")


if __name__ == "__main__":
    unittest.main()
