// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { summary } from './context.mjs';

const now = Date.parse('2026-12-22T23:15:00Z');
const stamp = new Date(now - 1000).toISOString();
const queue = {date: stamp, scanDate: stamp, status: 'current', items: [{reason: 'sensitive'}]};
const report = {
  schema: 1, queueDate: stamp, scanDate: stamp, complete: true, generated: stamp,
  kev: {state: 'current', retrieved: stamp}, sharedWork: [], directMatches: [{package: 'sensitive'}],
  receipts: [], evidence: {}, counts: {raw: 1, pending: 1, HIGH: 1, highIds: 1, HIGHOverdue: 1},
};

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
