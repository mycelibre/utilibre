// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loggingOff, onlyWebAndPort, recheckKuma} from './kuma-runtime.mjs';
import {reviewedItems} from './build-queue.mjs';

const image = 'sha256:' + '1'.repeat(64);
const service = 'utilibre-community-uptime-kuma-1';
const now = Date.now();
const items = [['tedious', 'CVE-2026-150442'], ['sudo', 'CVE-2026-150135']].map(([pkg, id], i) => ({
  key: String(i).repeat(64), status: 'needs-review', id, package: pkg, scope: 'runtime-image',
  artifact: image, containers: [service], reviewBy: new Date(now - 1000).toISOString(),
}));
const decisions = items.map(({key}) => ({
  key, status: 'mitigated', reason: 'Temporary mitigation in a synthetic fixture',
  reviewedAt: new Date(now - 10).toISOString(), expiresAt: new Date(now + 60000).toISOString(),
}));
const rows = reviewedItems(items, decisions, now, new Set());
const binding = {image, state: 'original', pid: '42'};
const good = {inspect: () => binding, monitors: () => true, daemon: pid => pid === '42'};
const fail = () => { throw Error('unavailable'); };
const open = checked => checked.filter(row => row.status === 'needs-review').map(row => row.package);

test('Kuma reads every monitor, including committed WAL changes, without writes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuma-monitors-'));
  const file = join(dir, 'fixture.db');
  const writer = new DatabaseSync(file);
  let reader;
  try {
    writer.exec("PRAGMA journal_mode=WAL; CREATE TABLE monitor(type TEXT, active INTEGER)");
    reader = new DatabaseSync(file, {readOnly: true});
    assert.equal(onlyWebAndPort(reader), false);
    writer.exec("INSERT INTO monitor VALUES ('http',1),('port',1)");
    assert.equal(onlyWebAndPort(reader), true);
    for (const type of [null, 'sqlserver', 'HTTP', 'unknown']) {
      writer.prepare('INSERT INTO monitor VALUES (?,0)').run(type);
      assert.equal(onlyWebAndPort(reader), false);
      writer.exec('DELETE FROM monitor WHERE active=0');
    }
    assert.throws(() => reader.exec('DELETE FROM monitor'));
    writer.exec("DROP TABLE monitor; CREATE VIEW monitor AS SELECT 'http' AS type");
    assert.equal(onlyWebAndPort(reader), false);
  } finally {
    reader?.close();
    writer.close();
    rmSync(dir, {recursive: true, force: true});
  }
});

test('Kuma remote logging requires the expected process namespace and both TCP tables', () => {
  const ps = 'PID  COMMAND\n42  dumb-init\n57  uptime-kuma';
  const lines = '  sl  local_address rem_address st\n';
  const port = (30343).toString(16).toUpperCase();
  const socket = proto => lines + ' 0: ' + '0'.repeat(proto === 'tcp' ? 8 : 32) + ':' + port + ' 00000000:0000 0A';
  assert.equal(loggingOff('42', ps, () => lines), true);
  assert.equal(loggingOff('42', ps + '\n91 sudo_logsrvd', () => lines), false);
  assert.equal(loggingOff('10', ps, () => lines), false);
  for (const proto of ['tcp','tcp6']) {
    assert.equal(loggingOff('42', ps, p => p === proto ? socket(p) : lines), false);
    assert.equal(loggingOff('42', ps, p => p === proto ? '' : lines), false);
  }
  assert.equal(loggingOff('42', ps, p => socket(p).replace(/0A$/, '01')), true);
  assert.equal(loggingOff('42', ps, () => lines + 'bad row'), false);
});

test('Kuma checks can only reopen existing matching mitigations, retaining deadlines', () => {
  assert.deepEqual(recheckKuma(rows, true, good), rows);
  assert.deepEqual(open(rows), []);
  const probes = {inspect: fail};
  for (const unchanged of [items, reviewedItems(items, decisions, now + 60000, new Set()),
    rows.map(row => ({...row, status: 'not-rechecked'})),
    rows.map(row => ({...row, status: 'not-affected'})),
    rows.map(row => ({...row, containers: ['other']})),
    rows.map(row => ({...row, id: 'unrelated'}))]) {
    assert.equal(recheckKuma(unchanged, true, probes), unchanged);
  }
  const result = recheckKuma(rows, true, {...good, monitors: fail});
  assert.deepEqual(open(result), ['tedious']);
  assert.equal(result[0].decision, undefined);
  assert.equal(result[0].reviewBy, items[0].reviewBy);
  assert.equal(result[1], rows[1]);
  assert.deepEqual(open(recheckKuma(rows, true, {...good, daemon: () => false})), ['sudo']);
});

test('Kuma evidence fails closed on incomplete scans, changed image, extra roles and concurrent restart', () => {
  const both = ['tedious', 'sudo'];
  let calls = 0;
  assert.deepEqual(open(recheckKuma(rows, false, good)), both);
  assert.deepEqual(open(recheckKuma(rows, true, {...good, inspect: fail})), both);
  assert.deepEqual(open(recheckKuma(rows, true, {...good, inspect: () => ({...binding, state: ++calls})})), both);
  for (const change of [{artifact: 'other'}, {containers: [service, 'other']}]) {
    assert.deepEqual(open(recheckKuma(rows.map(row => ({...row,...change})), true, good)), both);
  }
});

test('Kuma rechecks both monitor scope and disabled logging for the MongoDB mitigation', () => {
  const item = { ...items[0], id: 'CVE-2026-126837', package: 'mongodb', installed: '4.17.2' };
  const reviewed = reviewedItems([item], [decisions[0]], now, new Set());
  assert.equal(reviewed[0].status, 'mitigated');
  assert.deepEqual(recheckKuma(reviewed, true, good), reviewed);
  for (const change of [{ monitors: () => false }, { daemon: () => false },
    { monitors: fail }, { daemon: fail }, { inspect: fail }]) {
    const [reopened] = recheckKuma(reviewed, true, { ...good, ...change });
    assert.equal(reopened.status, 'needs-review');
    assert.equal(reopened.reviewBy, item.reviewBy);
    assert.equal(reopened.decision, undefined);
  }
  assert.deepEqual(open(recheckKuma(reviewed, false, good)), ['mongodb']);
  assert.deepEqual(open(recheckKuma([{ ...reviewed[0], artifact: 'other' }], true, good)), ['mongodb']);
  assert.deepEqual(open(recheckKuma([item], true, good)), ['mongodb']);
});
