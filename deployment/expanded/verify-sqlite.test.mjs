// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

test('expanded verifier requires Actual and Wakapi in a private restore under optimized Python', t => {
  const root = mkdtempSync(join(tmpdir(), 'expanded-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  execFileSync('python3', ['-IBO', '-c', `
import io, runpy, sqlite3, sys, tarfile
from pathlib import Path
from contextlib import closing
check = runpy.run_path("deployment/expanded/verify-sqlite.py")["check"]
snapshot = Path(sys.argv[1]) / "generation"
snapshot.mkdir()
archive = snapshot / "files.tar.gz"
for case in ("valid", "missing", "corrupt", "empty", "wrong-db", "link", "duplicate", "no-owner", "no-wakapi"):
    with tarfile.open(archive, "w:gz") as out:
        for name in ("wakapi/wakapi.db","actual/server-files/account.sqlite"):
            actual = name.endswith(".sqlite")
            if case == ("missing" if actual else "no-wakapi"):
                continue
            with closing(sqlite3.connect(":memory:")) as db:
                db.execute("CREATE TABLE users(id TEXT, is_admin INTEGER)")
                if actual and case != "wrong-db":
                    for table in ("sessions", "files", "auth", "user_access"):
                        db.execute("CREATE TABLE "+table+"(id INTEGER)")
                elif not actual and case != "no-owner":
                    db.execute("INSERT INTO users VALUES('utilibre-admin',1)")
                db.commit()
                b = db.serialize()
            if actual and case in ("empty", "corrupt"):
                b = b"" if case == "empty" else b"fixture"
            info = tarfile.TarInfo(name)
            info.size = len(b)
            if actual and case == "link":
                info.type = tarfile.SYMTYPE
                info.linkname = "wakapi/wakapi.db"
                info.size = 0
            out.addfile(info, io.BytesIO(b))
            if actual and case == "duplicate":
                out.addfile(info, io.BytesIO(b))
    try:
        check(archive)
    except (ValueError, sqlite3.DatabaseError):
        if case == "valid": raise
    else:
        if case != "valid": raise RuntimeError(case)
    if list(snapshot.parent.iterdir()) != [snapshot]: raise RuntimeError("leaked staging")
`, root], {timeout:30000});
  assert.deepEqual(readdirSync(join(root, 'generation')), ['files.tar.gz']);
});
