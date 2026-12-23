// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewCounts, summary } from './context.mjs';

const now = Date.parse('2026-12-22T23:15:00Z');
const stamp = new Date(now - 1000).toISOString();
const queue = {date: stamp, scanDate: stamp, status: 'current', items: [{reason: 'sensitive'}]};
const report = {
  schema: 1, queueDate: stamp, scanDate: stamp, complete: true, generated: stamp,
  kev: {state: 'current', retrieved: stamp}, sharedWork: [], directMatches: [{package: 'sensitive'}],
  receipts: [], evidence: {}, counts: {raw: 1, pending: 1, HIGH: 1, highIds: 1, HIGHOverdue: 1},
};

test('raw critical matches stay visible even when none await review', () => {
  const expiresAt = new Date(now + 1000).toISOString();
  const critical = {severity: 'CRITICAL', reviewBy: stamp, decision: {expiresAt}};
  const items = [{...critical, status: 'mitigated'}, {...critical, status: 'not-affected'},
    {severity: 'HIGH', status: 'needs-review', reviewBy: stamp, package: 'sensitive'},
    {severity: 'LOW', status: 'confirmed', reviewBy: expiresAt}];
  const [raw, pending] = reviewCounts({...queue, items}, now);
  assert.match(raw, /4 package\/target records including 2 critical and 1 high/);
  assert.match(pending, /Awaiting review — 2 package\/target records including 0 critical and 1 high/);
  assert.match(pending, /Past the review deadline — 1\./);
  assert.doesNotMatch(raw + pending, /sensitive/);
  assert.match(reviewCounts({...queue, items}, now + 1000)[1], /2 critical and 1 high/);
});

test('missing and partial queues cannot imply a clean scan', () => {
  for (const data of [null, {}, {items: []}]) {
    assert.match(reviewCounts(data, now)[0], /unavailable/);
  }
  assert.match(reviewCounts({...queue, status: 'partial'}, now)[0], /Coverage is incomplete/);
});

test('operator context contains counts only and rejects stale or partial evidence', () => {
  const body = summary(queue, report, now).join(' ');
  assert.match(body, /Open high records: 1. Distinct advisory IDs: 1/);
  assert.doesNotMatch(body, /sensitive/);
  for (const change of [{complete: false}, {scanDate: 'other'}, {queueDate: 'other'},
    {receipts: [{expires: stamp}], counts: {raw: 1, pending: 0}}, {generated: 'bad'},
    {kev: {state: 'stale'}}, {counts: {...report.counts, HIGH: 'sensitive'}}]) {
    assert.match(summary(queue, {...report, ...change}, now)[0], /unavailable/);
  }
  assert.match(summary(queue, report, now + 86400000)[0], /unavailable/);
  assert.match(summary(null, null, now)[0], /unavailable/);
});
