#!/usr/bin/env python3
"""Verify that the v0.70.0 migration preserved all pre-upgrade SQLite records."""

import argparse
import json
import sqlite3
from collections import Counter
from pathlib import Path


def quote(identifier):
    return '"' + identifier.replace('"', '""') + '"'


def verify(before, after, *, expect_upgrade):
    def tables(db):
        return {name for (name,) in db.execute(
            "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        )}

    def migrations(db):
        return {row[0] for row in db.execute(
            "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL"
        )}

    for db in (before, after):
        assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
        assert not db.execute("PRAGMA foreign_key_check").fetchall()
    assert tables(before) == tables(after), "Migration changed the set of tables"
    expected = {"20260818202017_allow_self_claims"} if expect_upgrade else set()
    assert migrations(after) - migrations(before) == expected
    assert not migrations(before) - migrations(after)
    if expect_upgrade:
        assert not after.execute(
            'SELECT 1 FROM "list" WHERE allowSelfClaims IS NOT 0 OR notForMe IS NOT 0'
        ).fetchone(), "Existing lists must retain their defaults"

    counts = {}
    for table in sorted(tables(before) - {"_prisma_migrations"}):
        name = quote(table)
        columns = ", ".join(quote(row[1]) for row in before.execute(f"PRAGMA table_info({name})"))
        query = f"SELECT {columns} FROM {name}"
        old_rows = Counter(before.execute(query))
        new_rows = Counter(after.execute(query))
        assert old_rows == new_rows, f"Migration changed existing values in {table}"
        counts[table] = old_rows.total()
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("--same-schema", action="store_true")
    args = parser.parse_args()
    with (
        sqlite3.connect(args.before.resolve().as_uri() + "?mode=ro", uri=True) as before,
        sqlite3.connect(args.after.resolve().as_uri() + "?mode=ro", uri=True) as after,
    ):
        counts = verify(before, after, expect_upgrade=not args.same_schema)
        print(json.dumps({"integrity": "ok", "foreignKeys": "ok", "preservedRecords": counts}, indent=2))
