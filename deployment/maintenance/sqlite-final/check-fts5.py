# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Use the extracted Debian binaries in separate, disconnected processes."""
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def check(directory, step, expected):
    providers = {Path(line.split()[-1]) for line in Path('/proc/self/maps').read_text().splitlines()
                 if 'libsqlite3.so' in line}
    provider, = providers
    assert digest(provider) == expected
    assert sqlite3.sqlite_version == '3.54.1'
    path = directory / 'fixture.db'
    assert path.exists() == (step > 0)
    options = directory / 'options.json'
    with sqlite3.connect(path) as db:
        flags = sorted(row[0] for row in db.execute('pragma compile_options'))
        assert 'ENABLE_FTS5' in flags
        comparable = [s for s in flags if not s.startswith('COMPILER=')]
        if step == 0:
            with options.open('x') as out:
                json.dump(comparable, out)
            assert db.execute('pragma journal_mode=WAL').fetchone() == ('wal',)
            db.executescript("""
                CREATE VIRTUAL TABLE articles USING fts5(title, body);
                CREATE VIRTUAL TABLE titles USING fts4(title);
                CREATE VIRTUAL TABLE places USING rtree(id, west, east, south, north);
                INSERT INTO places VALUES(1,1,2,3,4);
                INSERT INTO titles VALUES('Utilibre');
            """)
        else:
            assert json.loads(options.read_text()) == comparable
        assert db.execute('pragma journal_mode').fetchone() == ('wal',)
        assert db.execute('SELECT count(*) FROM articles').fetchone() == (step * 240,)
        db.executemany('INSERT INTO articles VALUES (?, ?)',
                       [(f'Guatemala {step} {i}', 'Guía de café y cacao') for i in range(240)])
        db.commit()
        db.execute("INSERT INTO articles(articles) VALUES('optimize')")
        db.execute("INSERT INTO articles(articles) VALUES('integrity-check')")
        db.commit()
        expected_rows = (step + 1) * 240
        for query in ('cafe', 'title:Guatemala', 'NEAR(café cacao)', '"guía de café"', 'caca*'):
            result = db.execute('SELECT count(*) FROM articles WHERE articles MATCH ?', (query,))
            assert result.fetchone() == (expected_rows,)
        assert db.execute("SELECT title FROM titles WHERE titles MATCH 'utilibre'").fetchall() == [('Utilibre',)]
        assert db.execute('SELECT id FROM places WHERE south <= 3 AND north >= 3').fetchall() == [(1,)]
        assert db.execute('PRAGMA integrity_check').fetchall() == [('ok',)]
        assert not db.execute('PRAGMA foreign_key_check').fetchall()
        snapshot = directory / f'backup-{step}.db'
        assert not snapshot.exists()
        with sqlite3.connect(snapshot) as copy:
            db.backup(copy)
            assert copy.execute('PRAGMA integrity_check').fetchall() == [('ok',)]
            assert copy.execute('SELECT count(*) FROM articles').fetchone() == (expected_rows,)
        copy.close()
    db.close()
    return dict(step=step, sha256=expected, rows=expected_rows, compileOptions=flags,
                backupVerified=True, integrity=True)


if __name__ == '__main__':
    if not __debug__ or os.getuid() == 0 or os.environ.get('UTILIBRE_SECURITY_DISPOSABLE') != 'yes':
        sys.exit('Requires an isolated, unprivileged test process with assertions')
    print(json.dumps(check(Path('/work'), int(sys.argv[1]), sys.argv[2])))
