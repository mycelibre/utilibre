// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Read-only handoff. This command never publishes an approval or a job receipt.
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectAll, sourceIds, sources } from './backup-native.mjs';
import { compareReadback } from './restore-selection.mjs';
import { inventoryLock, policy } from './completion.mjs';
import { checkReceipts, classes, requireAttempt, reviewLocal, summarizeLocal } from './local-retention.mjs';

function sameInventory(ids, expected) {
  if (new Set(ids).size !== ids.length || ids.length !== expected.length ||
      ids.some(id => !expected.includes(id))) throw Error('inventory mismatch');
}

function passes(check) {
  try { check(); return true; } catch { return false; }
}

export function transitionStatus({ selection, reviews, upload, attempt, recovery, readback }, now) {
  const unselectable = selection.problems.map(p => p.source);
  sameInventory([...selection.snapshots.map(s => s.id), ...unselectable], sourceIds);
  sameInventory(reviews.map(r => r.id), classes.map(c => c.id));
  const holds = [];
  const blockedClasses = [];
  for (const review of reviews) {
    if (!Array.isArray(review.held)) throw Error('inventory unavailable');
    // Keep the planner's freshness, independence and pack rules as the sole
    // authority on replacements. A raw directory count cannot establish this.
    if (review.blocked) blockedClasses.push(review.id);
    if (review.held.length) {
      const { id, held, reasons } = summarizeLocal(review);
      holds.push({ id, held, reasons });
    }
  }
  const uploadAndRecovery = passes(() => checkReceipts(upload, recovery, now));
  const matchingAttempt = passes(() => requireAttempt(upload, attempt));
  // A metadata-only observation cannot attest to an independent retrieval.
  // Keep that outcome separate even if an older generation remains held.
  const expected = readback?.expected;
  let readbackStatus = compareReadback(expected,readback?.observed);
  if (readbackStatus==='pass') {
    // A component observation cannot stand in for the whole uploaded selection.
    const ids = [...new Set(expected.files.map(f=>f.source))];
    if (!passes(()=>sameInventory(ids,sourceIds)) || expected.snapshot!==upload?.snapshot ||
        expected.selectionHash!==upload?.selectionHash) readbackStatus='fail';
  }
  const blocked = (readback !== undefined && readbackStatus !== 'pass') || holds.length || blockedClasses.length || unselectable.length ||
    !uploadAndRecovery || !matchingAttempt;
  return { policy, observedAt:new Date(now).toISOString(), status:blocked ? 'blocked' : 'checks-passed',
    selected:selection.snapshots.length, unselectable, classes:reviews.length, blockedClasses,
    holds, uploadAndRecovery, matchingAttempt, readbackStatus };
}

async function receipt(path) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.uid !== 0 || (stat.mode & 0o022) || stat.size > 1048576) return;
    return JSON.parse(await file.readFile('utf8'));
  } finally { await file.close(); }
}

async function inspect() {
  if (process.getuid() !== 0 || process.argv.length !== 2) throw Error('usage');
  const release = inventoryLock(sources[0].root);
  try {
    const selection = await selectAll(sources);
    const reviews = [];
    for (const spec of classes) reviews.push(await reviewLocal(spec));
    const [upload, attempt, recovery] = await Promise.all([
      '/opt/utilibre/storagebox/private/last-success.json',
      '/opt/utilibre/storagebox/private/upload-attempt.json',
      '/var/lib/utilibre-maintenance/recovery.json',
    ].map(path => receipt(path).catch(() => undefined)));
    const result = transitionStatus({ selection, reviews, upload, attempt, recovery }, Date.now());
    console.log(JSON.stringify(result, null, 2));
    if (result.status !== 'checks-passed') process.exitCode = 1;
  } finally { release(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  inspect().catch(() => {
    console.error('Transition inventory unavailable. Check usage, lock and permissions privately.');
    process.exitCode = 2;
  });
}
