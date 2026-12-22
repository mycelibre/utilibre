# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Fail-closed tests for the two Alpine 3.23 profiles. No Docker required."""
import copy
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = spec_from_file_location("verify_pollaris", Path(__file__).with_name("verify-pollaris.py"))
check = module_from_spec(spec)
spec.loader.exec_module(check)


class Rebuild(unittest.TestCase):
    def setUp(self):
        self.base = dict(Id=check.ADDY_BASE, Config={"User": "root"}, RootFS={"Layers": ["base"]})
        self.one = dict(Id="a", Config={"User": "root"}, RootFS={"Layers": ["base", "pkg", "test"]})
        self.two = copy.deepcopy(self.one)
        self.two["Id"] = "b"
        self.old = dict(app="code", world="world", entry="exec", fpm="php", sqlite="old",
                        packages={"busybox": "v", "sqlite-libs": "3.53.4-r0"})
        self.new = copy.deepcopy(self.old)
        self.new["packages"]["sqlite-libs"] = "3.54.1-r1"
        self.new["sqlite"] = check.LIBRARY + "  /usr/lib/libsqlite3.so.0"
        self.again = copy.deepcopy(self.new)

    def verify(self, addy=True):
        images = json.dumps([self.base, self.one, self.two])
        with patch.object(check, "docker", return_value=images), \
                patch.object(check, "measure", side_effect=[self.old, self.new, self.again]), \
                patch.object(check, "check_rspamd") as trial:
            result = check.verify("tag-a", "tag-b", Path(".") if addy else None)
            if addy:
                trial.assert_called_once_with(Path("."), check.ADDY_BASE, "a", "b")
                self.assertEqual(result["containers"], ["utilibre-addy-app-1"])
            else:
                trial.assert_not_called()
                self.assertEqual(result["containers"], check.ROLES)
            self.assertTrue(result["passed"])

    def test_both_profiles(self):
        self.verify()
        self.base["Id"] = check.BASE
        for image in self.base, self.one, self.two:
            image["Config"]["User"] = "82:82"
        self.verify(addy=False)

    def test_reject_drift(self):
        for obj, key, wrong in [
            (self.base, "Id", check.BASE),
            (self.two, "Id", "a"),
            (self.one["Config"], "User", "82:82"),
            (self.two["RootFS"], "Layers", ["other", "pkg", "test"]),
            (self.old["packages"], "sqlite-libs", "3.53.4-r1"),
            (self.new["packages"], "busybox", "other"),
            (self.again, "world", "changed"),
            (self.new, "sqlite", "different file"),
            (self.again, "app", "changed"),
        ]:
            with self.subTest(key=key), patch.dict(obj, {key: wrong}), self.assertRaises(ValueError):
                self.verify()

    def test_partial_or_duplicate_inventory(self):
        for output in ["", "a b\n" * 7, "missing-fields\n" * 7]:
            with patch.object(check, "docker", return_value=output), self.assertRaises(ValueError):
                check.measure("a", True)

    def test_rspamd(self):
        replies = ["3.53.4 1 ok", "3.54.1 2 ok", "3.53.4 3 ok", "3.54.1 4 ok"]
        with tempfile.TemporaryDirectory() as root:
            with patch.object(check, "docker", side_effect=replies) as docker:
                check.check_rspamd(Path(root), "old", "new", "repeat")
            for call, image in zip(docker.call_args_list, ("old", "new", "old", "repeat"), strict=True):
                args = call.args
                self.assertEqual(args[args.index("--network") + 1], "none")
                self.assertIn("--read-only", args)
                self.assertEqual(args[-4:], ("rspamadm", image, "lua", "-b"))
                self.assertIn("src=" + root + "/", args[args.index("--mount") + 1])
            for bad in ["", "3.54.1 3 ok", "3.53.4 1 ok", "3.53.4 3 corrupt", "3.53.4 3 ok extra"]:
                with self.subTest(bad=bad), patch.object(check, "docker", side_effect=replies[:2] + [bad]), \
                        self.assertRaisesRegex(ValueError, "step 3"):
                    check.check_rspamd(Path(root), "old", "new", "repeat")
            self.assertEqual(list(Path(root).iterdir()), [])


if __name__ == "__main__":
    unittest.main()
