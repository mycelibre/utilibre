# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Compare two local Alpine 3.23 SQLite rebuilds. Pollaris is the default profile."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

BASE = "sha256:6f66e6118c5935beb05e37d74f7b9840025ba62edf3301ff0c397b4d50ee43db"
ADDY_BASE = "sha256:1937d659e5207b6074d08b5ac38d95a45874e2e4ab18961b5f221feb1ff241ec"
LIBRARY = "b9201458da4e3cd608014f623df38891dece140597fbd6dcd7ec843e0c7415c3"
ROLES = ["utilibre-pollaris-worker-1", "utilibre-pollaris-pollaris-1"]
ISOLATED = ("run", "--rm", "--pull", "never", "--network", "none", "--read-only",
            "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--cpus", "1",
            "--pids-limit", "64", "--memory", "384m")


def docker(*args, stdin=None):
    return subprocess.check_output(["docker", *args], input=stdin, text=True, timeout=90, stderr=subprocess.PIPE)


def measure(image_id, addy=False):
    checks = """
        test -f /var/www/anonaddy/artisan
        find /var/www/anonaddy /etc/cont-init.d /etc/s6 -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum
        sha256sum /etc/apk/world /usr/local/bin/gosu /usr/sbin/php-fpm84
        for bin in /usr/bin/rspamadm /usr/bin/gpg /usr/libexec/keyboxd /usr/lib/libheimntlm.so.0; do
            ldd "$bin" | grep -F 'libsqlite3.so.0 => /usr/lib/libsqlite3.so.0' >/dev/null
        done
    """ if addy else """
        php-fpm -t
        find /app /usr/local/etc -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum
        sha256sum /etc/apk/world /usr/local/bin/docker-php-entrypoint /usr/local/sbin/php-fpm
    """
    lines = docker(*ISOLATED, "--entrypoint", "sh", image_id, "-ec", "set -o pipefail\n" + checks + """
        sha256sum /usr/lib/libsqlite3.so.0
        awk '/^P:/{p=substr($0,3)} /^V:/{print p,substr($0,3)}' /lib/apk/db/installed | sort
    """).splitlines()
    if len(lines) < 6 or any(len(line.split()) != 2 for line in lines):
        raise ValueError("Incomplete image measurements")
    packages = dict(line.split() for line in lines[5:])
    if len(packages) != len(lines) - 5:
        raise ValueError("Duplicate package")
    return dict(app=lines[0], world=lines[1], entry=lines[2], fpm=lines[3],
                sqlite=lines[4], packages=packages)


def check_rspamd(workdir, original, candidate, repeat):
    # The mail image uses SQLite through Rspamd, not PHP. Never start SMTP.
    command = """local db = require('rspamd_sqlite3').open('/trial/mail.sqlite')
        for r in db:rows('CREATE TABLE IF NOT EXISTS trials(n INTEGER PRIMARY KEY)') do end
        for r in db:rows('INSERT INTO trials DEFAULT VALUES RETURNING n') do end
        for r in db:rows('SELECT sqlite_version() AS ver, count(*) AS n, (SELECT integrity_check FROM pragma_integrity_check) AS checked FROM trials') do
            print(r.ver, r.n, r.checked)
        end"""
    script = " ".join(line.strip() for line in command.splitlines()) + "\n"
    with tempfile.TemporaryDirectory(dir=workdir.resolve(strict=True)) as trial:
        for step, image in enumerate((original, candidate, original, repeat), 1):
            output = docker(*ISOLATED, "-i", "--mount", f"type=bind,src={trial},dst=/trial",
                            "--workdir", "/trial", "--entrypoint", "rspamadm", image,
                            "lua", "-b", stdin=script)
            version = "3.53.4" if image == original else "3.54.1"
            if output.split() != [version, str(step), "ok"]:
                raise ValueError(f"Rspamd SQLite reopen or integrity check failed at step {step}")


def verify(first, second, addy_workdir=None):
    addy = addy_workdir is not None
    parent, user = (ADDY_BASE, "root") if addy else (BASE, "82:82")
    base, candidate, repeat = json.loads(docker("image", "inspect", "--", parent, first, second))
    if (base["Id"] != parent or base["Config"]["User"] != user or first == second
            or candidate["Id"] == repeat["Id"]):
        raise ValueError("Expected the locked parent and two distinct build images")
    for image in (candidate, repeat):
        if (image["Config"] != base["Config"] or
                image["RootFS"]["Layers"][:-2] != base["RootFS"]["Layers"]):
            raise ValueError("Runtime configuration or base layers changed")
    old, new, again = [measure(x["Id"], addy) for x in (base, candidate, repeat)]
    expected = {**old, "sqlite": LIBRARY + "  /usr/lib/libsqlite3.so.0",
                "packages": {**old["packages"], "sqlite-libs": "3.54.1-r1"}}
    if old["packages"].get("sqlite-libs") != "3.53.4-r0" or expected != new or new != again:
        raise ValueError("Unexpected package, application, PHP or library change")
    if addy:
        check_rspamd(addy_workdir, parent, candidate["Id"], repeat["Id"])
    return dict(base=parent, imageId=candidate["Id"], candidate=first, repeat=repeat["Id"],
                applicationUnchanged=True, unrelatedPackagesUnchanged=True, baseline=old,
                candidateProof=new, containers=["utilibre-addy-app-1"] if addy else ROLES, passed=True,
                **({"rspamdReopen": ["original", "candidate", "rollback", "repeat"]} if addy else {}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first")
    parser.add_argument("second")
    parser.add_argument("--addy-workdir", type=Path, help="Test Addy with a disposable Rspamd database here")
    args = parser.parse_args()
    print(json.dumps(verify(args.first, args.second, args.addy_workdir), indent=2))
