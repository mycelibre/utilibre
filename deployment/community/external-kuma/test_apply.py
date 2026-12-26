import copy
import base64
import json
import subprocess
import unittest
from pathlib import Path

from apply import PROGRAM, WITNESS_PAGE, validate_manifest


class ManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((Path(__file__).parent / "targets.json").read_text())

    def test_current_manifest_covers_every_enabled_service_id(self):
        manifest = validate_manifest(self.manifest)
        covered = {service for target in manifest["targets"] for service in target["services"]}
        self.assertEqual(len(covered), manifest["enabledServiceCount"])
        self.assertEqual(len(manifest["targets"]), 87)
        self.assertTrue(covered.isdisjoint({"grist", "donetick", "kitchenowl", "wakapi", "bytestash", "candlr", "linkding", "opengist", "penpot", "projects", "reactive-resume", "trip"}))
        self.assertEqual(len(covered), 99)
        releases = json.loads((Path(__file__).parent / "release-targets.json").read_text())
        by_id = {t["id"]: t for t in manifest["targets"]}
        for release in releases["targets"]:
            self.assertEqual(by_id[release["id"]]["url"], release["url"])
            self.assertEqual(by_id[release["id"]]["interval"], release["interval"])

    def test_witness_is_opt_in_and_pinned(self):
        manifest = copy.deepcopy(self.manifest)
        manifest["targets"].append(dict(WITNESS_PAGE))
        self.assertEqual(len(validate_manifest(manifest)["targets"]), len(self.manifest["targets"]) + 1)
        for key, value in (("keyword", "wrong key"), ("url", "https://witness.utilibre.org/add-checkpoint"),
                           ("interval", 120), ("type", "http"), ("name", "Witness signer")):
            invalid = copy.deepcopy(manifest)
            invalid["targets"][-1][key] = value
            with self.assertRaises(ValueError):
                validate_manifest(invalid)

    def test_witness_settings_and_replay_without_a_real_kuma(self):
        # Exercise the actual JS adapter with a synthetic local socket and status page.
        def attempt(existing, mode="apply"):
            manifest = base64.b64encode(json.dumps({"targets": [WITNESS_PAGE]}).encode()).decode()
            program = (PROGRAM.replace("__MANIFEST__", manifest).replace("__CREDENTIALS__", "e30=")
                       .replace("__MODE__", json.dumps(mode)))
            fixture = """
const existing = EXISTING;
let list;
const socket = {
  on(event, cb) { if (event === 'connect') queueMicrotask(cb); },
  once(event, cb) { list = cb; }, timeout() { return this; }, disconnect() {},
  emit(event, ...args) {
    if (event === 'getMonitorList') return list(existing);
    if (event === 'add') console.log(JSON.stringify(args[0]));
    else if (!['login','getStatusPage','saveStatusPage'].includes(event)) throw Error(event);
    args.at(-1)(null, {ok:true, monitorID:17, config:{}});
  }
};
const fake = name => name === './package.json' ? {version:'2.5.12'} : {io:()=>socket};
const offline = async () => ({ok:true,json:async()=>({publicGroupList:[]})});
(function(require,fetch) {
""".replace("EXISTING", json.dumps(existing))
            return subprocess.run(["node", "-"], text=True, capture_output=True, timeout=8,
                                  input=fixture + program + "\n})(fake,offline);")
        dry = attempt([], "check")
        self.assertEqual(json.loads(dry.stdout)["missing"], 1)
        first = attempt([])
        self.assertEqual(first.returncode, 0, first.stderr)
        settings, result = map(json.loads, first.stdout.splitlines())
        self.assertEqual(result["added"], 1)
        self.assertEqual(settings["keyword"], WITNESS_PAGE["keyword"])
        self.assertEqual(settings["accepted_statuscodes"], ["200"])
        self.assertFalse(settings["ignoreTls"])
        self.assertEqual(settings["maxredirects"], 0)
        current = dict(settings, id=17, notificationIDList={"1": True})
        repeat = json.loads(attempt([current]).stdout)
        self.assertEqual((repeat["reused"], repeat["added"], repeat["witnessHasNotification"]), (1, 0, True))
        for bad in ([dict(current, type="http")], [dict(current, keyword="different")],
                    [dict(current, ignoreTls=True)], [current, current]):
            refused = attempt(bad)
            self.assertNotEqual(refused.returncode, 0)
            self.assertEqual(refused.stdout, "")

    def test_rejects_url_tricks_and_duplicate_endpoints(self):
        for url in ("https://utilibre.org.evil/", "https://u:p@utilibre.org/",
                    "https://utilibre.org/?token=1", "http://utilibre.org/"):
            invalid = copy.deepcopy(self.manifest)
            invalid["targets"][0]["url"] = url
            with self.assertRaises(ValueError):
                validate_manifest(invalid)
        invalid = copy.deepcopy(self.manifest)
        invalid["targets"][1]["url"] = invalid["targets"][0]["url"]
        with self.assertRaises(ValueError):
            validate_manifest(invalid)

    def test_rejects_unreviewed_port_and_size(self):
        invalid = copy.deepcopy(self.manifest)
        port = next(target for target in invalid["targets"] if target["type"] == "port")
        port["port"] = 22
        with self.assertRaises(ValueError):
            validate_manifest(invalid)
        invalid = copy.deepcopy(self.manifest)
        invalid["targets"] *= 3
        with self.assertRaises(ValueError):
            validate_manifest(invalid)

    def test_only_reviewed_gothub_replacement_is_allowed(self):
        manifest = validate_manifest(self.manifest)
        gothub = next(target for target in manifest["targets"] if target["id"] == "gothub")
        self.assertEqual(gothub["url"], "https://gothub.utilibre.org/api/v1/version")
        self.assertEqual(gothub["replacesUrl"], "https://gothub.utilibre.org/")
        for field, value in (("replacesUrl", "https://gothub.utilibre.org/other"),
                             ("url", "https://gothub.utilibre.org/"),
                             ("id", "other")):
            invalid = copy.deepcopy(self.manifest)
            item = next(target for target in invalid["targets"] if target["id"] == "gothub")
            item[field] = value
            with self.assertRaises(ValueError):
                validate_manifest(invalid)


if __name__ == "__main__":
    unittest.main()
