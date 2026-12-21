// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {postDelivery, deliverySummary, postDeliveryWindow, metadataToday} from './check-kittygram-delivery.mjs';

const now = Date.parse('2026-12-20T01:02:00Z');
const date = '2026-12-19';

test('one local read separates attempted metadata requests from local suppression', () => {
  let calls = 0;
  const report = metadataToday(now, (binary, args, options) => {
    calls++;
    assert.equal(binary, 'docker');
    assert.deepEqual(args, ['exec', 'utilibre-kittygram-cache-1', 'valkey-cli', '--raw', 'HMGET',
      'kg:delivery:20261220', 'metadata_attempted', 'metadata_valid_data', 'metadata_rate_limited',
      'metadata_denied', 'metadata_failed', 'metadata_other_response', 'metadata_suppressed_cooldown',
      'metadata_suppressed_budget', 'metadata_suppressed_unavailable']);
    assert.ok(options.timeout <= 5000 && options.maxBuffer <= 1024);
    return '21\n9\n3\n5\n2\n1\n4361\n4\n7\n';
  });
  assert.equal(calls, 1);
  assert.deepEqual(report, {date: '2026-12-20', status: 'observed', attempted: 21,
    outcomes: {valid: 9, limited: 3, denied: 5, failed: 2, other: 1, unclassified: 1},
    suppressed: {cooldown: 4361, budget: 4, unavailable: 7}});
});

test('a full cooldown can suppress every attempt, while missing or inconsistent data stays unknown', () => {
  const sample = metadataToday(now, () => '\n\n\n\n\n\n42\n\n\n');
  assert.equal(sample.attempted, 0);
  assert.equal(sample.suppressed.cooldown, 42);
  const unknown = {date: '2026-12-20', status: 'unknown'};
  for (const reply of ['\n'.repeat(9), '1\n2\n' + '\n'.repeat(7), '1\n-2\n' + '\n'.repeat(7),
    '2\n' + '\n'.repeat(7), 'invalid\n' + '\n'.repeat(8), '1\n'.repeat(10)]) {
    assert.deepEqual(metadataToday(now, () => reply), unknown);
  }
  assert.deepEqual(metadataToday(now, () => { throw Error('private'); }), unknown);
});

test('a follow-up includes the rest of the starting day, full days and the partial current day', () => {
  const baseline = {time: new Date(now).toISOString(),
    today: postDelivery(now + 86400000, () => '1\n2\n3\n4\n2\n\n\n\n\n')};
  const dates = [];
  const run = (binary, args) => {
    assert.equal(binary, 'docker');
    if (args[0] === 'inspect') return '2026-12-17T14:00:00Z\n';
    assert.equal(args[4], 'HMGET');
    dates.push(args[5]);
    return '2\n2\n4\n7\n4\n\n1\n\n\n';
  };
  const report = postDeliveryWindow(baseline, run, () => now + 2 * 86400000);
  assert.deepEqual(dates, ['kg:delivery:20261220', 'kg:delivery:20261221', 'kg:delivery:20261222']);
  assert.deepEqual(report, {from: baseline.time, until: '2026-12-22T01:02:00.000Z',
    fresh: 5, cached: 4, stale: 9, failed: 17, total: 35, status: 'observed',
    failures: {limited: 10, missing: 0, denied: 3, unavailable: 0, other: 0, unclassified: 4}});
});

test('delivery windows reject cache restarts, resets, missing days and malformed baselines', () => {
  const initial = '1\n2\n3\n4\n2\n\n\n\n\n';
  const baseline = {time: new Date(now).toISOString(),
    today: postDelivery(now + 86400000, () => initial)};
  const read = (reply, boot = '2026-12-17T14:00:00Z', base = baseline) =>
    postDeliveryWindow(base, (_, args) => args[0] === 'inspect' ? boot : reply, () => now + 1000);
  const increased = '1\n2\n3\n8\n6\n\n\n\n\n';
  assert.equal(read(increased).status, 'majority-failed');
  for (const result of [read(initial), read(''), read('0\n2\n3\n10\n2\n\n\n\n\n'),
    read(increased, '2026-12-20T01:02:00.500Z'), read(increased, 'invalid'),
    read(increased, undefined, {}), read(increased, undefined, {...baseline, today: {...baseline.today, total: 1}})]) {
    assert.deepEqual(result, {status: 'unknown'});
  }
});

const blankDetails = '\n'.repeat(5);
test('operator summary distinguishes upstream success, fallback copies and missing data', () => {
  const summary = totals => deliverySummary(postDelivery(now, () => totals + blankDetails));
  assert.match(summary('1\n2\n3\n9\n'), /9 failures in 15 requests, with 1 fresh, 2 cached and 3 stale deliveries. Most requests failed.*9 other or unclassified/);
  assert.match(summary('\n1\n2\n\n'), /No fresh delivery observed/);
  assert.match(summary('invalid'), /could not be measured/);
  assert.doesNotMatch(summary('2\n\n\n\n'), /Most requests failed|No fresh/);
});
const empty = {limited: 0, missing: 0, denied: 0, unavailable: 0, other: 0, unclassified: 0};
test('reads only fixed daily aggregate fields without probing a profile', () => {
  let calls = 0;
  const report = postDelivery(now, (command, args, options) => {
    calls++;
    assert.equal(command, 'docker');
    assert.deepEqual(args, ['exec', 'utilibre-kittygram-cache-1', 'valkey-cli', '--raw',
      'HMGET', 'kg:delivery:20261219', 'posts_fresh', 'posts_cached', 'posts_stale', 'posts_failed',
      'failure_limited', 'failure_missing', 'failure_denied', 'failure_unavailable', 'failure_other']);
    assert.ok(options.timeout <= 5000 && options.maxBuffer <= 1024);
    return '32\n46\n43\n7075\n' + blankDetails;
  });
  assert.equal(calls, 1);
  assert.deepEqual(report, {date, fresh: 32, cached: 46, stale: 43, failed: 7075,
    failures: {...empty, unclassified: 7075}, total: 7196, status: 'majority-failed'});
  assert.deepEqual(postDelivery(now, () => '3\n\n1\n\n' + blankDetails),
    {date, fresh: 3, cached: 0, stale: 1, failed: 0, total: 4, failures: empty, status: 'observed'});
});

test('preserves partial-day counts and rejects inconsistent or malformed detail', () => {
  const read = fields => postDelivery(now, () => '10\n\n\n17\n' + fields + '\n');
  assert.deepEqual(read('1\n2\n3\n4\n5').failures,
    {limited: 1, missing: 2, denied: 3, unavailable: 4, other: 5, unclassified: 2});
  for (const fields of ['9\n9\n\n\n', 'x\n1\n2\n3\n4', '3\n2\n1']) {
    assert.deepEqual(read(fields), {date, status: 'unknown'});
  }
});

test('missing, malformed and failed reads never produce a clean observation or leak output', () => {
  for (const reply of ['\n\n\n\n', '0\n0\n0\n0\n', '1\n2\n3\n', 'x\n2\n3\n4\n',
    '0\n2\n3\n-1\n', '1\n2\n3\n4\nprivate\n', '1\n2\n3\n4']) {
    assert.deepEqual(postDelivery(now, () => reply + blankDetails), {date, status: 'unknown'});
  }
  assert.deepEqual(postDelivery(now, () => { throw Error('private'); }), {date, status: 'unknown'});
});
