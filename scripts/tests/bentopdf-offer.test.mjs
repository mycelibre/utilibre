import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeBentoEntry } from '../check-bentopdf-offer.mjs';

const old = '<li><p lang="en">BentoPDF 2.8.11-p1 old</p></li>';
const next = old.replace('-p1 ', '-p2 ');
const base = 'newer Chitchatter\n' + old + '\n';
const staged = base.replace(old, next);
const live = 'existing Chitchatter\n' + old + '\n';

test('BentoPDF staging keeps unrelated service entries byte-identical', () => {
  assert.equal(mergeBentoEntry(base, staged, live), live.replace(old, next));
});

test('reject ambiguous, unexpected or already replaced rows and changes outside scope', () => {
  for (const current of [live + old, live.replace('old', 'drift'), staged, '']) {
    assert.throws(() => mergeBentoEntry(base, staged, current));
  }
  for (const candidate of [base, staged.replace('newer', 'changed'), staged + '\n']) {
    assert.throws(() => mergeBentoEntry(base, candidate, live));
  }
});
