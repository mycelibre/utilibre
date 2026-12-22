"""Synthetic plan tests. The full offline replay also needs the recorded image exports."""
import hashlib
import json
import unittest

from prepare import HERE, INSTALLERS, PACKAGES, check_plan, checked_bytes, include_kuma_cli
from verify_image import check_config


class ShadowPlans(unittest.TestCase):
    def setUp(self):
        self.target = {"oldVersion": "1:1"}
        self.packages = {name: {"version": "1:2"} for name in PACKAGES["trixie"]}
        self.plan = ("2 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n"
                     "Inst login.defs [1:1] (1:2 local-deb [all])\n"
                     "Inst passwd [1:1] (1:2 local-deb [amd64])\n")

    def test_exact_upgrade(self):
        check_plan(self.plan, self.target, self.packages)

    def test_noble_pair_cannot_use_bookworm_inputs(self):
        spec = json.loads((HERE / "spec.json").read_bytes())
        packages = spec["suites"]["noble"]["packages"]
        rows = [r for r in spec["targets"].values() if r["suite"] == "noble"]
        self.assertCountEqual([r["services"] for r in rows],
                              [["public-utility-redlib"], ["mumble-mumble"], ["addy-db"]])
        for row in rows:
            plan = self.plan.replace("login.defs", "login").replace("[all]", "[amd64]")
            plan = plan.replace("1:1", row["oldVersion"]).replace("1:2", packages["passwd"]["version"])
            check_plan(plan, row, packages)
            with self.assertRaises(ValueError):
                check_plan(plan, row, spec["suites"]["bookworm"]["packages"])
            with self.assertRaises(ValueError):
                check_plan(plan.replace("Inst login ", "Inst login.defs "), row, packages)

    def test_vendor_archives_are_separate(self):
        spec = json.loads((HERE / "spec.json").read_bytes())
        vendor = spec["suites"]["trixie-dhi"]["packages"]
        rows = [r for r in spec["targets"].values() if r["suite"] == "trixie-dhi"]
        self.assertCountEqual([r["services"] for r in rows],
                              [["expanded-penpot-exporter"], ["expanded-penpot-frontend"]])
        for row in rows:
            plan = self.plan.replace("1:1", row["oldVersion"]).replace("1:2", vendor["passwd"]["version"])
            check_plan(plan, row, vendor)
            with self.assertRaises(ValueError):
                check_plan(plan, row, spec["suites"]["trixie"]["packages"])

    def test_kuma_combo(self):
        spec = json.loads((HERE / "spec.json").read_bytes())
        cli = json.loads((HERE.parent / "sqlite-final/cli-inputs.json").read_bytes())
        key = cli["target"]["manifest"]
        row = spec["targets"][key]
        pair = spec["suites"]["bookworm"]["packages"]
        combined = include_kuma_cli(key, row, pair)
        self.assertNotIn("sqlite3", pair)
        plan = self.plan.replace("login.defs", "login").replace("1:1", row["oldVersion"])
        plan = plan.replace("1:2", pair["login"]["version"]).replace("2 upgraded", "3 upgraded")
        plan += f'Inst sqlite3 [{cli["oldVersion"]}] ({cli["version"]} local-deb [amd64])\n'
        check_plan(plan, row, combined)
        for invalid in [plan.replace("sqlite3", "libsqlite3-0"), plan.replace(cli["oldVersion"], "1:1"),
                        plan.replace("3 upgraded", "2 upgraded"), plan.replace(cli["version"], "3.56.0")]:
            with self.assertRaises(ValueError):
                check_plan(invalid, row, combined)
        for field in ("artifact", "statusSha256", "runtimeUser", "suite", "services"):
            with self.assertRaises(ValueError):
                include_kuma_cli(key, {**row, field: "other"}, pair)
        with self.assertRaises(ValueError):
            include_kuma_cli("sha256:" + "0"*64, row, pair)

    def test_runtime_contract(self):
        old = dict(architecture="amd64", os="linux", history=[{}], rootfs={"diff_ids": ["base"]},
                   config={"User": "1000", "Healthcheck": {"Test": ["CMD-SHELL", "extra/healthcheck"]}})
        new = {**old, "history": [{}, {}], "rootfs": {"diff_ids": ["base", "layer"]}}
        check_config(old, new)
        for change in ({"config": {"User": "1000"}}, {"history": [{}]},
                       {"rootfs": {"diff_ids": ["different", "layer"]}}, {"config": {"User": "0"}}):
            with self.assertRaises(ValueError):
                check_config(old, {**new, **change})

    def test_other_plans(self):
        for invalid in ("", self.plan + "Purg passwd\n", self.plan + "Remv login\n",
                        self.plan + "Inst other [1:1] (1:2 local-deb [all])\n",
                        self.plan.replace("login.defs", "passwd"),
                        self.plan.replace("0 newly", "10 newly"),
                        self.plan.replace("[1:1]", "[1:0]"),
                        self.plan.replace("(1:2 ", "(1:3 "),
                        self.plan.replace("local-deb", "network")):
            with self.subTest(plan=invalid), self.assertRaises(ValueError):
                check_plan(invalid, self.target, self.packages)

    def test_trial_scope_and_installers(self):
        spec = json.loads((HERE / "spec.json").read_bytes())
        self.assertIs(spec["deployPermission"], False)
        self.assertEqual(len(spec["targets"]), 31)
        # Both runtime refreshes change dpkg status, preserving the target suite,
        # installer and process identity of each earlier reader image.
        for service in ("community-rssbridge", "services-freshrss"):
            versions = [(key, value) for key, value in spec["targets"].items()
                        if value["services"] == [service]]
            self.assertEqual(len(versions), 2)
            (previous, old), (current, new) = versions
            self.assertNotEqual(previous, current)
            self.assertNotEqual(old["artifact"], new["artifact"])
            self.assertNotEqual(old["statusSha256"], new["statusSha256"])
            self.assertEqual(new, {**old, "artifact": current, "statusSha256": new["statusSha256"]})
        # Rebuilding only the frontend must preserve the locked Debian database.
        original = spec["targets"]["sha256:64014ef97f636cb7168445b452a2478f4b7e37d90bf61a27e96e79c03d4427e2"]
        frontend = "sha256:871ec18281c1ace189b9dc5946e3db4f5b4d0c9be7c3edddb4ca67147f131659"
        self.assertEqual(spec["targets"][frontend], {**original, "artifact": frontend})
        for key, path in INSTALLERS.items():
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), spec["installerSha256"][key])
            with self.assertRaises(ValueError):
                checked_bytes(path, "0" * 64)
        for manifest, target in spec["targets"].items():
            self.assertRegex(manifest, r"^sha256:[a-f0-9]{64}$")
            self.assertRegex(target["artifact"], r"^sha256:[a-f0-9]{64}$")
            self.assertRegex(target["statusSha256"], r"^[a-f0-9]{64}$")
            self.assertEqual(target["installer"] == "cryptpad",
                             target["services"] == ["pack-cryptpad-cryptpad"])
            suite = target["suite"]
            self.assertEqual(set(spec["suites"][suite]["packages"]), set(PACKAGES[suite]))


if __name__ == "__main__":
    unittest.main()
