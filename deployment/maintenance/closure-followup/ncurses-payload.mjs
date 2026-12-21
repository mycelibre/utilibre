// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Compare with the executable manifests retained by review-ncurses.mjs.
// Returns evidence only. A matching version string alone is insufficient.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const references = new Map([
 ['6.5+20250216-2+dhi4', {
  archive: '54821f5e17572f0badc7059efefb54fb54d9e8a28449274f478735314f22474d',
  manifest: 'aada5fa61f6fb41480295e55a794324b18dd8cfb26c372ed9621db926389e163',
 }],
 ['6.4-4+utilibre1', {
  archive: '2c2f76d5a44273f095f505228294796401e79874dd240868aa8dcb7403dac8b1',
  manifest: '3cb8b929e27db552bb2d0d999df90dfb5fd2868e621487cc83544b3c3a39eb07',
 }],
]);

export function executableManifest(records) {
 const paths = new Set();
 const files = [];
 for (const r of records) {
  if (r.type === 'directory' || !/^\/(usr\/)?bin\//.test(r.path)) continue;
  assert(/^\/(usr\/)?bin\/[A-Za-z0-9._+-]+$/.test(r.path) && !paths.has(r.path));
  paths.add(r.path);
  const path = r.path;
  if (r.type === 'regular') {
   assert.match(r.sha256, /^[a-f0-9]{64}$/);
   files.push({path, type: 'file', sha256: r.sha256});
  } else {
   assert.equal(r.type, 'symlink');
   assert(r.target);
   files.push({path, type: 'symlink', target: r.target});
  }
 }
 assert(files.some(f => f.path === '/usr/bin/infocmp' && f.type === 'file'));
 return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function checkedPayload(row, inventory) {
 assert.equal(row.id, 'CVE-2025-69720');
 assert.equal(row.type, 'debian');
 assert.equal(row.package, 'ncurses-bin');
 assert.equal(inventory.package, row.package);
 assert.equal(inventory.installed, row.installed);
 const ref = references.get(row.installed);
 assert(ref, 'Unknown ncurses package');
 const files = executableManifest(inventory.records);
 const manifest = createHash('sha256').update(JSON.stringify(files)).digest('hex');
 assert.equal(manifest, ref.manifest, 'Installed executable or link differs');
 return {...ref, files};
}
