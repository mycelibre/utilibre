// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import plan from './inputs.json' with { type: 'json' };

const hash = data => createHash('sha256').update(data).digest('hex');
function files(root, prefix = '') {
  assert(lstatSync(root).isDirectory());
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const name = prefix + entry.name;
    if (entry.isDirectory()) return files(join(root, entry.name), name + '/');
    assert(entry.isFile(), name);
    return [name];
  });
}

// Read exported image filesystems. Never contact an engine or the cache.
export function verifyImage(root, role) {
  assert(['previous', 'candidate', 'rollback'].includes(role));
  const names = role === 'candidate' ? { ...plan.assets } :
    { ...plan.inheritedAssets, ...plan.priorAssets };
  if (role === 'candidate') {
    assert.equal(hash(readFileSync(join(root, 'yopass-server'))), plan.server);
    for (const name of plan.compressed) names[name] = names[name.slice(0, -3)];
  }
  if (role === 'rollback') {
    for (const name of plan.overlap) {
      assert(!Object.hasOwn(names, name) && Object.hasOwn(plan.assets, name), name);
      names[name] = plan.assets[name];
    }
  }
  const base = join(root, 'public');
  return verifyAssets(names, files(base), name => readFileSync(join(base, name)));
}

export function verifyAssets(names, observed, read) {
  assert.deepEqual([...observed].sort(), Object.keys(names).sort());
  for (const [name, digest] of Object.entries(names)) {
    const data = read(name);
    const unpacked = name.endsWith('.gz') ? gunzipSync(data, { maxOutputLength: 16 << 20 }) : data;
    assert.equal(hash(unpacked), digest, name);
  }
  return Object.keys(names).length;
}
