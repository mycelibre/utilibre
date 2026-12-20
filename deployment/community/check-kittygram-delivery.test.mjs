// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {postDelivery} from './check-kittygram-delivery.mjs';

const now = Date.parse('2026-12-20T01:02:00Z');
const date = '2026-12-19';

test('reads only four daily aggregate fields without probing a profile', () => {
  let calls = 0;
  const report = postDelivery(now, (command, args, options) => {
    calls++;
    assert.equal(command, 'docker');
    assert.deepEqual(args, ['exec', 'utilibre-kittygram-cache-1', 'valkey-cli', '--raw',
      'HMGET', 'kg:delivery:20261219', 'posts_fresh', 'posts_cached', 'posts_stale', 'posts_failed']);
    assert.ok(options.timeout <= 5000 && options.maxBuffer <= 1024);
    return '32\n46\n43\n7075\n';
  });
  assert.equal(calls, 1);
  assert.deepEqual(report, {date, fresh: 32, cached: 46, stale: 43, failed: 7075,
    total: 7196, status: 'majority-failed'});
  assert.deepEqual(postDelivery(now, () => '3\n\n1\n\n'),
    {date, fresh: 3, cached: 0, stale: 1, failed: 0, total: 4, status: 'observed'});
});

test('missing, malformed and failed reads never produce a clean observation or leak output', () => {
  for (const reply of ['\n\n\n\n', '0\n0\n0\n0\n', '1\n2\n3\n', 'x\n2\n3\n4\n',
    '0\n2\n3\n-1\n', '1\n2\n3\n4\nprivate\n', '1\n2\n3\n4']) {
    assert.deepEqual(postDelivery(now, () => reply), {date, status: 'unknown'});
  }
  assert.deepEqual(postDelivery(now, () => { throw Error('private'); }), {date, status: 'unknown'});
});
