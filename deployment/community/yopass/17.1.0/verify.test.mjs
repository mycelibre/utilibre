// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import plan from './inputs.json' with { type: 'json' };
import { gzipSync } from 'node:zlib';
import { verifyAssets, verifyImage } from './verify.mjs';

test('Yopass pins the reporting patch and a distinct rollback with the lazy worker and fonts', () => {
  const patch = readFileSync(new URL('./footer.patch', import.meta.url));
  assert.equal(createHash('sha256').update(patch).digest('hex'), plan.patch);
  assert.equal(new Set([plan.previous, plan.id, plan.rollbackId]).size, 3);
  assert.deepEqual(plan.overlap, Object.keys(plan.assets).filter(name =>
    /^assets\/(decryption\.worker-.*\.js|ibm-plex-mono-latin-400-normal-.*\.woff2?)$/.test(name)));
  assert.equal(plan.overlap.length, 3);
  const old = { ...plan.priorAssets, ...plan.inheritedAssets };
  for (const name of plan.overlap) assert(!Object.hasOwn(old, name));
  assert.deepEqual(plan.compressed, Object.keys(plan.assets)
    .filter(name => name.startsWith('assets/') && /\.(css|js)$/.test(name)).map(name => name + '.gz').sort());
});
test('Yopass refuses a misspelled image role before reading a filesystem', () => {
  assert.throws(() => verifyImage(null, 'rollbak'), assert.AssertionError);
});

test('Yopass checks the file set and decompressed bytes, including equal-size substitutions', () => {
  const digest = createHash('sha256').update('worker').digest('hex');
  const expected = { worker: digest, 'worker.gz': digest };
  const names = Object.keys(expected);
  const bytes = { worker: Buffer.from('worker'), 'worker.gz': gzipSync('worker') };
  const read = name => bytes[name];
  assert.equal(verifyAssets(expected, names, read), 2);
  for (const observed of [['worker'], ['worker', 'worker'], ['worker', 'other'], [...names, 'extra']]) {
    assert.throws(() => verifyAssets(expected, observed, read), assert.AssertionError);
  }
  bytes['worker.gz'] = gzipSync('broken');
  assert.throws(() => verifyAssets(expected, names, read), /worker.gz/);
  bytes.worker = Buffer.from('broken');
  assert.throws(() => verifyAssets(expected, names, read), /worker/);
});
