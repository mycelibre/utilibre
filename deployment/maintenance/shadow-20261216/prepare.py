#!/usr/bin/env python3
"""Plan locked Debian and Ubuntu upgrades against an exported image without installation."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
INSTALLERS = {"debian-runtime-refresh": HERE.parent / "Dockerfile.debian-runtime-refresh",
              "cryptpad": HERE / "cryptpad.sh"}
PACKAGES = {"bookworm": ("login", "passwd"), "noble": ("login", "passwd"),
            "trixie": ("login.defs", "passwd"),
            "trixie-dhi": ("login.defs", "passwd")}


def checked_bytes(path, expected=None):
    if not stat.S_ISREG(path.lstat().st_mode) or path.stat().st_size > 8 * 1024**2:
        raise ValueError(f"Expected a small regular file for {path.name}")
    data = path.read_bytes()
    if expected and hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected digest for {path.name}")
    return data


def check_plan(text, target, packages):
    changes = [line.split() for line in text.splitlines() if line.startswith("Inst ")]
    if (sum(line.startswith(f"{len(packages)} upgraded, 0 newly installed, 0 to remove and ")
            for line in text.splitlines()) != 1 or
            any(line.startswith(("Remv ", "Purg ")) for line in text.splitlines()) or
            sorted(row[1] for row in changes if len(row) > 1) != sorted(packages) or
            len(changes) != len(packages)):
        raise ValueError("Unexpected APT change set")
    for row in changes:
        old = packages[row[1]].get("oldVersion", target["oldVersion"])
        if row[2:5] != ["[" + old + "]", "(" + packages[row[1]]["version"], "local-deb"]:
            raise ValueError("Unexpected APT version or source")


def include_kuma_cli(key, target, packages):
    cli = json.loads((HERE.parent / "sqlite-final/cli-inputs.json").read_bytes())
    base = cli["target"]
    if (cli["schemaVersion"] != 1 or cli["deployPermission"] is not False or
            cli["approval"] != "isolated-trial-only" or target["suite"] != "bookworm" or
            target["services"] != ["community-uptime-kuma"] or
            key != base["manifest"] or target["runtimeUser"] != base["user"] or
            target["artifact"] != base["artifact"] or target["statusSha256"] != base["statusSha256"]):
        raise ValueError("The CLI build is restricted to the pinned Kuma image")
    return {**packages, "sqlite3": {k: cli[k] for k in ("oldVersion", "version", "sha256")}}


def prepare(manifest, status, archives, dest, *, with_kuma_cli=False):
    spec = json.loads((HERE / "spec.json").read_bytes())
    if (spec["schemaVersion"] != 1 or spec["deployPermission"] is not False or
            spec["approval"] != "isolated-trial-only"):
        raise ValueError("Expected the offline trial lock")
    key = "sha256:" + hashlib.sha256(checked_bytes(manifest)).hexdigest()
    if key not in spec["targets"]:
        raise ValueError("Unsupported Linux amd64 manifest")
    target = spec["targets"][key]
    db = checked_bytes(status, target["statusSha256"])
    names = PACKAGES[target["suite"]]
    packages = spec["suites"][target["suite"]]["packages"]
    if set(packages) != set(names):
        raise ValueError("Wrong suite package set")
    if with_kuma_cli:
        packages = include_kuma_cli(key, target, packages)
        names = (*names, "sqlite3")
    installer = target["installer"]
    checked_bytes(INSTALLERS[installer], spec["installerSha256"][installer])
    dest = dest.absolute()
    if (dest != dest.resolve() or not dest.is_relative_to("/var/tmp/codex") or
            dest.is_symlink() or dest.exists() or shutil.disk_usage(dest.parent).free < 64 * 1024**2):
        raise ValueError("Use a new private scratch directory under /var/tmp/codex")
    with tempfile.TemporaryDirectory(dir=dest.parent) as work:
        root = Path(work)
        for folder in ("empty", "lists", "packages"):
            (root / folder).mkdir()
        (root / "status").write_bytes(db)
        sums = []
        for name in names:
            filename = name + ".deb"
            digest = packages[name]["sha256"]
            (root / "packages" / filename).write_bytes(checked_bytes(archives / filename, digest))
            sums.append(f"{digest}  {filename}\n")
        # No repository, inherited APT hooks or credentials. Operate on copies only.
        config = root / "apt.conf"
        config.write_text(f'Dir::Etc "{root}/empty";\nDir::Etc::parts "-";\nDir::Etc::main "-";\n')
        args = ["apt-get", "--simulate", "--no-download", "--only-upgrade", "--no-install-recommends",
                "-o", f"Dir::State::status={root}/status", "-o", f"Dir::State::lists={root}/lists",
                "-o", f"Dir::Cache={root}", "-o", f"Dir::Etc::sourceparts={root}/empty",
                "-o", f"Dir::Etc::preferencesparts={root}/empty", "-o", "Dir::Etc::sourcelist=/dev/null",
                "install", *["./packages/" + p + ".deb" for p in names]]
        with (root / "plan.log").open("w+b") as output:
            result = subprocess.run(args, cwd=root, stdin=subprocess.DEVNULL, stdout=output,
                                    stderr=subprocess.STDOUT, timeout=15,
                                    env={"LC_ALL": "C", "PATH": "/usr/bin:/bin", "APT_CONFIG": str(config)})
            output.seek(0)
            text = output.read(65537)
        if result.returncode or len(text) > 65536:
            raise ValueError("APT simulation failed or exceeded its output limit")
        check_plan(text.decode("utf-8"), target, packages)
        # Recheck the state inside the ordinary Dockerfile immediately before installing.
        sums.append(target["statusSha256"] + "  /var/lib/dpkg/status\n")
        (root / "packages" / "SHA256SUMS").write_text("".join(sums))
        receipt = {"manifest": key, **target, "packages": packages,
                   "stage": "simulation-only", "deployPermission": False}
        dest.mkdir(mode=0o700)
        (root / "packages").rename(dest / "packages")
        (dest / "plan.json").write_text(json.dumps(receipt, sort_keys=True, indent=2) + "\n")
        return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--with-kuma-cli", action="store_true",
                        help="Also stage the matching Bookworm SQLite CLI build on Kuma only")
    for option in ("manifest", "status", "archives", "output"):
        parser.add_argument("--" + option, required=True, type=Path)
    args = parser.parse_args()
    if os.geteuid() == 0:
        parser.error("Use an unprivileged disconnected worker")
    try:
        print(json.dumps(prepare(args.manifest, args.status, args.archives, args.output,
                                 with_kuma_cli=args.with_kuma_cli), sort_keys=True))
    except (ValueError, KeyError, OSError, subprocess.TimeoutExpired) as exc:
        parser.error(str(exc))
