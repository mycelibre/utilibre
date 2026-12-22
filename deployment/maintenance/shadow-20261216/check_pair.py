# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Review a pair of existing offline image assessments. Never scan, waive or release."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import sys

from prepare import HERE, PACKAGES, checked_bytes


def check_delta(delta, suite, old_version, packages):
    """Report version-only changes separately, keeping their full severity and count."""
    distro = "ubuntu" if suite == "noble" else "debian"
    expected = set(PACKAGES[suite])
    if set(packages) != expected or suite not in ("trixie", "bookworm", "noble", "trixie-dhi"):
        raise ValueError("Unsupported vendor package set")
    if suite == "trixie-dhi":
        # Debian's tracker reports the base revision. Only these pinned DHI
        # builds have been compared with the vendor's signed package index.
        lock = json.loads((HERE / "spec.json").read_bytes())["suites"][suite]
        if old_version != "1:4.17.4-2+dhi1" or packages != lock["packages"]:
            raise ValueError("Unrecognised DHI build")
    fixed, continuing = [], []
    for row in delta["noLongerDetected"]:
        name = row["PkgName"]
        if (name not in expected or row["Type"] != distro or row["InstalledVersion"] != old_version):
            raise ValueError("Unexpected change outside the pinned package pair")
        new_version = packages[name]["version"]
        if row["VulnerabilityID"] == "CVE-2026-150246":
            fixed_version = new_version
            if suite == "trixie-dhi":
                if new_version != "1:4.17.5-0+deb13u1+dhi0":
                    raise ValueError("Unexpected DHI revision")
                fixed_version = "1:4.17.5-0+deb13u1"
            if row["FixedVersion"] != fixed_version or row["Severity"] != "HIGH":
                raise ValueError("Unexpected advisory or fix version")
            fixed.append(name)
        else:
            continuing.append({**row, "InstalledVersion": new_version})
    if sorted(fixed) != sorted(expected):
        raise ValueError("Expected one fixed match for each package")

    def occurrences(items):
        return Counter(json.dumps(i, sort_keys=True) for i in items)

    if occurrences(continuing) != occurrences(delta["newlyDetected"]):
        raise ValueError("Review all additional changes, including severity and metadata")
    return {"removedAdvisoryMatches": len(fixed), "continuingVersionChanges": len(continuing)}


def check_images(old, new, base_config, user):
    if old["ImageID"] != base_config or not re.fullmatch("sha256:[a-f0-9]{64}", base_config):
        raise ValueError("Assessment does not match the pinned parent manifest")
    for record in (old, new):
        config = record["ImageConfig"]
        if (config["os"] != "linux" or config["architecture"] != "amd64" or
                config["config"].get("User", "") != user or not record["DiffIDs"] or
                config["rootfs"]["diff_ids"] != record["DiffIDs"]):
            raise ValueError("Unsupported platform, runtime user or layer record")
    if (new["ImageID"] == base_config or not re.fullmatch("sha256:[a-f0-9]{64}", new["ImageID"]) or
            old["ImageConfig"]["config"] != new["ImageConfig"]["config"] or
            old["DiffIDs"] != new["DiffIDs"][:-1]):
        raise ValueError("Candidate must add one layer and preserve runtime configuration")


def inspect_pair(manifest, before, after):
    scripts = HERE.parents[2] / "scripts"
    sys.path.insert(0, str(scripts))
    module = importlib.util.spec_from_file_location("assessment", scripts / "assess-repair-candidate.py")
    assessment = importlib.util.module_from_spec(module)
    module.loader.exec_module(assessment)
    spec = json.loads((HERE / "spec.json").read_bytes())
    raw_manifest = checked_bytes(manifest)
    digest = "sha256:" + hashlib.sha256(raw_manifest).hexdigest()
    pin = spec["targets"][digest]
    records, reports = [], []
    for path in (before, after):
        info = assessment.inspect_assessment(path)
        age = datetime.now(timezone.utc) - datetime.fromisoformat(info["completedAt"].replace("Z", "+00:00"))
        if info["expectedType"] != "image" or info["freshness"] != "fresh" or not 0 <= age.total_seconds() < 86400:
            raise ValueError("Require current, complete image assessments")
        report = assessment.read_json(path)
        if report["context"] != "refreshed" or report["adapterSha256"] != assessment.sha256(module.origin):
            raise ValueError("Assessment adapter or input scope differs")
        records.append(assessment.read_json(path.parent / "raw.json")["Metadata"])
        reports.append(report)
    check_images(*records, json.loads(raw_manifest)["config"]["digest"], pin["runtimeUser"])
    delta = assessment.compare(*reports)
    summary = check_delta(delta, pin["suite"], pin["oldVersion"], spec["suites"][pin["suite"]]["packages"])
    return {**summary, "baseManifest": digest, "candidateConfig": records[1]["ImageID"],
            "snapshot": reports[0]["snapshotSha256"], "rawHashes": [r["rawSha256"] for r in reports],
            "occurrences": [len(r["findings"]) for r in reports], "releaseApproval": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("manifest", "before", "after"):
        parser.add_argument(key, type=Path)
    try:
        print(json.dumps(inspect_pair(**vars(parser.parse_args())), sort_keys=True))
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.error(str(error))
