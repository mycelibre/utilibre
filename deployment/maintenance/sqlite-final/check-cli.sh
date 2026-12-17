#!/bin/sh
# Use only in an isolated candidate with an empty, disk-backed temporary volume.
set -eu
test "$(id -u)" = 1000
dir=$(mktemp -d /tmp/kuma-cli.XXXXXXXX)
trap 'rm -f "$dir/source.db" "$dir/restored.db" "$dir/output.sql"; rmdir "$dir"' EXIT
cd "$dir"
sqlite() { /usr/bin/sqlite3 -batch -bail -init /dev/null "$@"; }
test "$(sqlite :memory: 'SELECT sqlite_version()')" = 3.55.0
sqlite source.db <<'SQL'
CREATE TABLE example(id INTEGER PRIMARY KEY, label TEXT);
INSERT INTO example(label) VALUES ('Café'),('example'),('third');
DELETE FROM example WHERE id>1 ORDER BY id DESC LIMIT 1;
SQL
sqlite source.db '.recover' > output.sql
test "$(head -n 3 output.sql)" = '.dbconfig defensive off
.safe
BEGIN;'
sqlite restored.db < output.sql > /dev/null
test "$(sqlite restored.db 'PRAGMA integrity_check')" = ok
test "$(sqlite restored.db 'SELECT id,label FROM example ORDER BY id')" = '1|Café
2|example'
test "$(sqlite :memory: <<'SQL'
CREATE VIRTUAL TABLE docs USING fts5(value);
INSERT INTO docs VALUES ('ordinary check');
SELECT json_array(count(*)) FROM docs WHERE docs MATCH 'ordinary';
SQL
)" = '[1]'
/usr/local/bin/node - <<'JS'
const sqlite = require('/app/node_modules/@louislam/sqlite3');
const db = new sqlite.Database('restored.db', sqlite.OPEN_READONLY);
db.get('SELECT count(*) AS n FROM example', (err, row) => {
    if (err || row.n !== 2) throw err || new Error('Unexpected restored data');
    db.close();
});
JS
echo "SQLite CLI recovery, integrity, LIMIT, FTS5, JSON and native Kuma read passed."
