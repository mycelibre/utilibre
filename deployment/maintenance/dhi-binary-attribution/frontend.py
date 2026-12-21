# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Compare the pinned Penpot frontend, including resident libraries, with offline archives."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
SPEC = json.loads((HERE / "frontend-20261221.json").read_bytes())
LIBRARIES = {"libc.so.6", "libcrypto.so.3", "libssl.so.3", "libpcre2-8.so.0.14.0"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def installed_file(root, name):
    item = Path(name)
    require(item.is_absolute() and ".." not in item.parts, "Invalid package path")
    directory = root
    for part in item.parts[1:-1]:
        directory /= part
        require(not directory.is_symlink(), f"Indirect path to {name}")
    return directory / item.name


def measure(root, package):
    identities = {}
    for path, expected in package["files"].items():
        file = installed_file(root, path)
        require(not file.is_symlink() and file.is_file() and digest(file) == expected, path)
        if file.name in LIBRARIES:
            info = file.stat()
            identities[path] = (os.major(info.st_dev), os.minor(info.st_dev), info.st_ino)
    for path, target in package["links"].items():
        link = installed_file(root, path)
        require(link.is_symlink() and os.readlink(link) == target, path)
    return identities


def resident(maps, expected):
    found = set()
    for line in maps.splitlines():
        fields = line.split(None, 5)
        if len(fields) != 6:
            continue
        path = fields[5]
        if Path(path.removesuffix(" (deleted)")).name not in LIBRARIES:
            continue
        device = tuple(int(part, 16) for part in fields[3].split(":"))
        require(expected.get(path) == (*device, int(fields[4])), "Unexpected loaded library")
        found.add(path)
    require(found == set(expected) and {Path(p).name for p in found} == LIBRARIES,
            "Incomplete resident library set")


def runtime():
    def docker(*args):
        return subprocess.check_output(["docker", *args], text=True, timeout=15)

    name = SPEC["role"]
    info, = json.loads(docker("inspect", name))
    require(info["Image"] == SPEC["image"] and info["State"]["Running"], "Different deployment")
    pids = []
    for line in docker("top", name, "-eo", "pid,comm").splitlines()[1:]:
        pid, command = line.split()
        require(command == "nginx", "Unexpected process")
        pids.append(int(pid))
    require(len(pids) >= 2 and info["State"]["Pid"] in pids, "Missing nginx process")
    return info["Id"], info["State"]["Pid"], sorted(pids)


def verify(archives, scratch):
    # Reuse the maintenance archive verifier, including its documentation exclusions.
    require(__debug__, "Archive verification requires Python assertions")
    spec = importlib.util.spec_from_file_location(
        "package_reader", HERE.parent / "security-20261122/review-glibc.py")
    reader = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(reader)
    reader.ROOT = scratch
    inputs = scratch / "debian-acquisition"
    inputs.mkdir()
    original = runtime()
    cid, pid, pids = original
    root = Path("/proc", str(pid), "root")
    records = installed_file(root, "/var/lib/dpkg/status").read_text().split("\n\n")
    evidence, identities = {}, {}
    for name, pin in SPEC["packages"].items():
        record, = (r.splitlines() for r in records if r.startswith("Package: " + name + "\n"))
        require("Status: install ok installed" in record and "Version: " + pin["actual"] in record, name)
        fragment = installed_file(root, "/var/lib/dpkg/status.d/" + name)
        require(not fragment.is_symlink() and digest(fragment) == pin["fragment"] and
                "Version: " + pin["stale"] in fragment.read_text().splitlines(), name)
        file = name + ".deb"
        archive = inputs / file
        archive.write_bytes((archives / file).read_bytes())
        require(digest(archive) == pin["sha256"], "Unexpected archive " + file)
        reader.VERSION = pin["actual"]
        payload = reader.payload(dict(file=file, name=name, sha256=pin["sha256"]))
        identities.update(measure(root, payload))
        evidence[name] = {**pin, **payload}
    for process in pids:
        resident(Path("/proc", str(process), "maps").read_text(), identities)
    require(runtime() == original, "Deployment changed during review")
    return dict(image=SPEC["image"], container=cid, processes=len(pids),
                loaded=sorted(identities), packages=evidence)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path)
    args = parser.parse_args()
    base = Path(os.environ["TMPDIR"]).resolve(strict=True)
    require(base.is_relative_to("/var/tmp/codex"), "Use private disk scratch under /var/tmp/codex")
    with tempfile.TemporaryDirectory(dir=base) as tmp:
        print(json.dumps(verify(args.archives, Path(tmp)), sort_keys=True))
