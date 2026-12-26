# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Read only the expected SQLite members into a new private directory."""

import shutil
import sqlite3
import sys
import tarfile
import tempfile
from contextlib import closing
from pathlib import Path

ACTUAL = "actual/server-files/account.sqlite"
WAKAPI = "wakapi/wakapi.db"
LIMIT = 256 * 1024**2


def check(archive):
    with tempfile.TemporaryDirectory(prefix=".sqlite-check-", dir=archive.parent.parent) as tmp:
        with tarfile.open(archive, "r:gz") as source:
            names = (ACTUAL, WAKAPI)
            files = {path + suffix for path in names for suffix in ("", "-wal", "-journal")}
            seen = set()
            for item in source:
                if item.name not in files:
                    continue
                if (item.name in seen or not item.isfile() or item.size > LIMIT
                        or (item.name in names and item.size == 0)):
                    raise ValueError("Invalid SQLite member")
                seen.add(item.name)
                dest = Path(tmp, Path(item.name).name)
                with source.extractfile(item) as src, dest.open("xb") as dst:
                    shutil.copyfileobj(src, dst)
            if not set(names) <= seen:
                raise ValueError("Missing SQLite member")

        for name in names:
            db = Path(tmp, Path(name).name)
            with closing(sqlite3.connect(db.as_uri() + "?mode=rw", uri=True)) as conn:
                conn.execute("PRAGMA trusted_schema=OFF")
                conn.execute("PRAGMA query_only=ON")
                if conn.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                    raise ValueError("SQLite integrity")
                tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                if name == ACTUAL:
                    if not {"users", "sessions", "files", "auth", "user_access"} <= tables:
                        raise ValueError("Actual schema")
                elif "users" not in tables or conn.execute(
                    "SELECT is_admin FROM users WHERE id='utilibre-admin'"
                ).fetchall() != [(1,)]:
                    raise ValueError("Wakapi control")


if __name__ == "__main__":
    check(Path(sys.argv[1]).resolve(strict=True))
