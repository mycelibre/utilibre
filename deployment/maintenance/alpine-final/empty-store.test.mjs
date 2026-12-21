// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stopEmptyStore} from './empty-store.mjs';

function fixture(responses, elapsed = 500) {
  const actions = [], times = [0, elapsed];
  const command = async (...args) => { actions.push(args.join(' ')); return responses.shift(); };
  const stop = async timeout => { actions.push('stop ' + timeout); };
  return {actions, run: () => stopEmptyStore({command, stop, now: () => times.shift()})};
}
test('a bounded write pause precedes the second all-database check and stop', async () => {
  const f = fixture(['# Keyspace','0','OK','# Keyspace','0']);
  await f.run();
  assert.deepEqual(f.actions, ['INFO keyspace','DBSIZE','CLIENT PAUSE 60000 WRITE','INFO keyspace','DBSIZE','stop 8']);
});
test('refuse any nonempty database or ambiguous response before pausing writes', async () => {
  for (const reply of [['# Keyspace\ndb2:keys=1'],['# Keyspace','2'],[''],['NOAUTH']]) {
    const f = fixture(reply);
    await assert.rejects(f.run);
    assert.deepEqual(f.actions, ['INFO keyspace','DBSIZE'].slice(0, f.actions.length));
  }
});
test('if a writer raced the pause, an error occurred or checks timed out, resume without stopping', async () => {
  for (const [result, elapsed] of [[['ERR']], [['OK','# Keyspace','1']], [['OK','# Keyspace\ndb1:keys=1']], [['OK','# Keyspace','0'],5000]]) {
    const f = fixture(['# Keyspace','0',...result],elapsed);
    await assert.rejects(f.run);
    assert.equal(f.actions.at(-1),'CLIENT UNPAUSE');
    assert(!f.actions.some(x=>x.startsWith('stop')));
  }
});
