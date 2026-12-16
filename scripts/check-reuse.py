"""Report FSFE REUSE results. In comparison mode, fail on new gaps or lint errors."""

import argparse
import json
from pathlib import Path
import subprocess
import sys


def lint(root):
    tool = subprocess.run(
        ["reuse", "--root", str(root.resolve()), "--no-multiprocessing", "lint", "--json"],
        stdout=subprocess.PIPE, timeout=180, check=False,
    )
    report = json.loads(tool.stdout)
    summary = report["summary"]
    if report["reuse_tool_version"] != "6.3.0" or not summary["files_total"]:
        raise ValueError("Expected REUSE 6.3.0 and a nonempty file inventory")
    if tool.returncode != (0 if summary["compliant"] else 1):
        raise ValueError("Unexpected REUSE exit status")
    print(f"{root}  {json.dumps(summary, sort_keys=True)}")
    return report


def gaps(report, *, baseline=False):
    allowed = {"missing_copyright_info", "missing_licensing_info"}
    # Older trees can be missing license texts now present in the candidate.
    if baseline:
        allowed.add("missing_licenses")
    errors = [k for k, v in report["non_compliant"].items() if v and k not in allowed]
    if errors:
        raise ValueError(f"REUSE lint errors {errors}. Run reuse lint for details.")
    missing = {(item["path"], field) for item in report["files"]
               for field in ("copyrights", "spdx_expressions") if not item[field]}
    if not missing and not report["summary"]["compliant"] and not (
        baseline and report["non_compliant"]["missing_licenses"]
    ):
        raise ValueError("Unrecognized noncompliance. Run reuse lint for details.")
    return missing


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, help="directory of a clean prior revision")
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()
    current = lint(args.root)
    remaining = gaps(current)
    if args.base is None:
        return int(not current["summary"]["compliant"])
    existing = gaps(lint(args.base), baseline=True)
    new = remaining - existing
    print(f"Files with unresolved attribution: {len({path for path, _ in remaining})}. "
          f"New missing fields: {len(new)}.")
    for path, field in sorted(new)[:40]:
        print(f"Missing {field} in {ascii(path)}")
    if remaining:
        print("Full REUSE compliance is still pending.")
    return int(bool(new))


if __name__ == "__main__":
    sys.exit(main())
