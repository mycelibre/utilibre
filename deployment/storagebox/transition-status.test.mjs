// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceIds } from './backup-native.mjs';
import { policy } from './completion.mjs';
import { classes } from './local-retention.mjs';
import { transitionStatus } from './transition-status.mjs';

const now = Date.parse('2026-12-25T18:00:00Z');
const date = new Date(now - 3600000).toISOString();
function fixture() {
  const selectionHash = 'a'.repeat(64);
  return {
    selection: { snapshots: sourceIds.map(id => ({ id })), problems: [] },
    reviews: classes.map(({ id }) => ({ id, held: [], keep: 2, eligible: 0 })),
    upload: { policy, selectionHash, date, snapshot:'b'.repeat(64), sourceIds,
      scope:'native-app-snapshots', sourceCount:sourceIds.length, status:'uploaded-and-metadata-checked',
      retention:{ policy:'7 daily + 4 weekly, capped at 28 days', kept:4, metadataChecked:true } },
    attempt: { policy, selectionHash, date, status:'passed' },
    recovery: { policy, date, scope:'representative', status:'passed', results:
      ['freshrss-native-restore','storagebox-encrypted-roundtrip'].map(id => ({ id, status:'passed' })) },
  };
}

test('transition separates a new selectable generation, two replacements and historical holds', () => {
  const data = fixture();
  const id = 'identity';
  const review = data.reviews.find(r => r.id === id);
  Object.assign(review, { blocked:'private-detail', keep:0, held:[{ name:'private-file', reason:'private-exception' }] });
  data.selection.snapshots = data.selection.snapshots.filter(s => s.id !== id);
  data.selection.problems.push({ source:id, reason:'private-detail' });
  let report = transitionStatus(data, now);
  assert.deepEqual(report.unselectable, [id]);
  assert.deepEqual(report.blockedClasses, [id]);
  assert.deepEqual(report.holds, [{ id, held:1, reasons:{ other:1 } }]);
  assert.doesNotMatch(JSON.stringify(report), /private-|[0-9a-f]{64}/);
  data.selection = fixture().selection;
  review.keep = 1;
  report = transitionStatus(data, now);
  assert.deepEqual(report.unselectable, []);
  assert.deepEqual(report.blockedClasses, [id]);
  assert.equal(report.status, 'blocked');
  delete review.blocked;
  review.keep = 2;
  report = transitionStatus(data, now);
  assert.deepEqual(report.blockedClasses, []);
  assert.equal(report.status, 'blocked');
  review.held = [];
  assert.equal(transitionStatus(data, now).status, 'checks-passed');
});

test('missing evidence, a failed retry or an expired receipt keeps the transition blocked', () => {
  for (const change of [d => { delete d.attempt; }, d => { d.attempt.status='failed'; },
    d => { d.attempt.selectionHash='c'.repeat(64); }, d => { delete d.upload; },
    d => { d.recovery.policy='legacy'; }, d => { d.recovery.date=new Date(now+1).toISOString(); },
    d => { d.upload.date=d.attempt.date=new Date(now-36*3600000).toISOString(); }]) {
    const data = fixture();
    change(data);
    assert.equal(transitionStatus(data, now).status, 'blocked');
  }
});

test('a similarly sized but substituted inventory or missing class cannot pass', () => {
  for (const change of [d => { d.reviews.pop(); }, d => { d.reviews[0] = d.reviews[1]; },
    d => { d.selection.snapshots[0].id = 'unapproved'; }, d => { d.selection.snapshots.pop(); },
    d => { d.reviews[0].held = undefined; }, d => { d.selection.snapshots[0] = d.selection.snapshots[1]; }]) {
    const data = fixture();
    change(data);
    assert.throws(() => transitionStatus(data, now), /inventory/);
  }
});
