// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Recheck only existing operator decisions. Missing measurements reopen the row.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';

const digest = value => createHash('sha256').update(value).digest('hex');
const hex = /^[a-f0-9]{64}$/;
const probe = fileURLToPath(new URL('./probe.py', import.meta.url));

export function matchingKeys(manifest, items, observed) {
  assert.equal(manifest.schemaVersion, 1);
  assert(manifest.bindings.length > 0 && manifest.bindings.length <= 256);
  const approved = new Map(manifest.bindings.map(row => [row.key, row.roles]));
  assert.equal(approved.size, manifest.bindings.length);
  const results = [];
  for (const item of items) {
    const roles = approved.get(item.key);
    if (!Array.isArray(roles) || !roles.length || roles.length !== new Set(roles).size) continue;
    if (item.scope !== 'runtime-image' || item.id !== 'CVE-2026-146838' || item.fixed ||
        item.status === 'not-rechecked' || !['libc6', 'libc-bin'].includes(item.package) ||
        !((item.type === 'debian' && item.severity === 'HIGH') ||
          (item.type === 'ubuntu' && item.severity === 'MEDIUM')) ||
        !/^sha256:[a-f0-9]{64}$/.test(item.artifact)) continue;
    if (digest([item.artifact, item.id, item.package, item.installed].join('\n')) !== item.key ||
        !isDeepStrictEqual(roles, [...item.containers].sort())) continue;
    if (roles.every(role => {
      const current = observed[role];
      return current?.image === item.artifact && hex.test(current.container) && current.started &&
        (current.ctype === 'builtin' || hex.test(current.ctype)) &&
        isDeepStrictEqual(current, manifest.evidence[role]);
    })) results.push(item.key);
  }
  return results;
}

export function verifyLocaleReview(hash, items) {
  assert(hex.test(hash));
  const path = '/var/lib/utilibre-maintenance/locale-conditions/' + hash + '.json';
  const info = lstatSync(path);
  assert(info.isFile() && info.uid === 0 && !(info.mode & 0o022) && info.size <= 1024 ** 2);
  const data = readFileSync(path);
  assert.equal(digest(data), hash);
  const manifest = JSON.parse(data);
  assert.equal(manifest.probeSha256, digest(readFileSync(probe)));
  const roles = Object.keys(manifest.evidence);
  assert(roles.length > 0 && roles.length <= 128);
  const result = execFileSync('python3', ['-IB', probe], {
    input: JSON.stringify(roles), encoding: 'utf8', timeout: 35000, maxBuffer: 131072,
  });
  return matchingKeys(manifest, items, JSON.parse(result));
}
