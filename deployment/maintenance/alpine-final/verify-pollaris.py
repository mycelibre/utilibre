# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Compare two local Pollaris builds and emit the existing native test's build.json."""
import argparse
import json
import subprocess

BASE = "sha256:6f66e6118c5935beb05e37d74f7b9840025ba62edf3301ff0c397b4d50ee43db"
LIBRARY = "b9201458da4e3cd608014f623df38891dece140597fbd6dcd7ec843e0c7415c3"
ROLES = ["utilibre-pollaris-worker-1", "utilibre-pollaris-pollaris-1"]


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True, timeout=90, stderr=subprocess.PIPE)


def measure(image_id):
    lines = docker("run", "--rm", "--pull", "never", "--network", "none", "--read-only",
                   "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--cpus", "1",
                   "--pids-limit", "64", "--memory", "384m", "--entrypoint", "sh", image_id,
                   "-ec", """
        set -o pipefail
        php-fpm -t
        find /app /usr/local/etc -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum
        sha256sum /etc/apk/world /usr/local/bin/docker-php-entrypoint /usr/local/sbin/php-fpm
        sha256sum /usr/lib/libsqlite3.so.0
        awk '/^P:/{p=substr($0,3)} /^V:/{print p,substr($0,3)}' /lib/apk/db/installed | sort
    """).splitlines()
    packages = dict(line.split() for line in lines[5:])
    if len(packages) != len(lines) - 5:
        raise ValueError("Duplicate package")
    return dict(app=lines[0], world=lines[1], entry=lines[2], fpm=lines[3],
                sqlite=lines[4], packages=packages)


def verify(first, second):
    base, candidate, repeat = json.loads(docker("image", "inspect", "--", BASE, first, second))
    if base["Id"] != BASE or base["Config"]["User"] != "82:82" or first == second:
        raise ValueError("Expected the locked parent and two separate build references")
    for image in (candidate, repeat):
        if (image["Config"] != base["Config"] or
                image["RootFS"]["Layers"][:-2] != base["RootFS"]["Layers"]):
            raise ValueError("Runtime configuration or base layers changed")
    old, new, again = [measure(x["Id"]) for x in (base, candidate, repeat)]
    expected = {**old, "sqlite": LIBRARY + "  /usr/lib/libsqlite3.so.0",
                "packages": {**old["packages"], "sqlite-libs": "3.54.1-r1"}}
    if old["packages"]["sqlite-libs"] != "3.53.4-r0" or expected != new or new != again:
        raise ValueError("Unexpected package, application, PHP or library change")
    return dict(base=BASE, imageId=candidate["Id"], candidate=first, repeat=repeat["Id"],
                applicationUnchanged=True, unrelatedPackagesUnchanged=True, baseline=old,
                candidateProof=new, containers=ROLES, passed=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first")
    parser.add_argument("second")
    args = parser.parse_args()
    print(json.dumps(verify(args.first, args.second), indent=2))
