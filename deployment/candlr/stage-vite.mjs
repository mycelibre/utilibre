// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Run in a disposable, offline worker. The two inputs are unpacked frontend
// directories. The output is a new OCI layer directory, never a live volume.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [base, built, out] = process.argv.slice(2);
assert.ok(process.argv.length === 5 && process.getuid() !== 0 && !existsSync('/var/run/docker.sock'),
  'Expected unprivileged worker and BASE_FRONTEND BUILT_FRONTEND NEW_LAYER');
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], {cwd: built, encoding: 'utf8'}).trim(),
  'c8ac0eb11703e92c6daa3ad7908f2f219265e1a3');
// The published 2.4 source and this older frontend have different UI code.
// Check the complete prepared source, including the three privacy edits.
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '.'],
  {cwd: built, encoding: 'utf8'}).split('\0').filter(Boolean).sort();
const inputs = files.map(name => {
  const file = join(built, name);
  assert.ok(lstatSync(file).isFile());
  return [name, createHash('sha256').update(readFileSync(file)).digest('hex')];
});
assert.equal(createHash('sha256').update(JSON.stringify(inputs)).digest('hex'),
  '962307a7b3c9f290e71a387e4b0a976b3102168ff9a6225427fe6fa2f1472434', 'unexpected frontend source');
assert.ok(!readdirSync(built).some(name => /^\.env(?:\.|$)/.test(name)), 'remove environment files');

const packages = ['node_modules/vite', 'node_modules/semver'];
const manifests = ['package.json', 'package-lock.json', 'node_modules/.package-lock.json'];
function check(root, hashes) {
  for (const [i, name] of manifests.entries()) {
    const file = join(root, name);
    assert.ok(lstatSync(file).isFile());
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), hashes[i], name);
  }
}
check(base, [
  '5d968f2e40f6fd0c693e081846113d9060d2dcb24ba32f769b22638fbbc89031',
  '4c6172642d080c92aab8c69074667f6bc0788feb7ac632b0912371cc23147088',
  'c813c733132f2d82e642f728ff3fac19f657625b027805cf8a5358893f2ecef0',
]);
check(built, [
  'd6091856e6e5442491ac5ddd5a7b4ecb1419c673f2b632980dc2cea4448a4b09',
  '8ddc3459292e0df0d50eb256e964293bcba4160009067e120ea6d87a1f66505a',
  '2967f2ffc8e5f20b34235ef27fa578480c4ceec35e1c87b76455704b41e9415a',
]);
const read = (root, path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
for (const lock of manifests.slice(1)) {
  const before = read(base, lock).packages;
  const after = read(built, lock).packages;
  for (const name of packages) {
    for (const [root, graph] of [[base, before], [built, after]]) {
      assert.equal(read(root, join(name, 'package.json')).version, graph[name].version);
    }
    delete before[name];
    delete after[name];
  }
  assert.deepEqual(after, before, 'unexpected additional dependency change');
}
assert.ok(lstatSync(join(built, 'dist/server/entry.mjs')).isFile());
const trees = ['dist', ...packages];
for (const name of trees) {
  const dir = join(built, name);
  assert.ok(lstatSync(dir).isDirectory());
  for (const entry of readdirSync(dir, {recursive: true, withFileTypes: true})) {
    if (entry.isSymbolicLink()) {
      const path = join(entry.parentPath, entry.name);
      assert.equal(path, join(built, 'node_modules/vite/node_modules/.bin/rolldown'));
      assert.equal(readlinkSync(path), '../rolldown/bin/cli.mjs');
      continue;
    }
    assert.ok(!entry.name.startsWith('.wh.') && (entry.isFile() || entry.isDirectory()), entry.name);
  }
}
mkdirSync(out, {mode: 0o700});
const target = join(out, 'app/frontend');
for (const name of [...manifests, ...trees]) {
  cpSync(join(built, name), join(target, name), {
    recursive: true, force: false, errorOnExist: true, verbatimSymlinks: true,
  });
}
// Hide obsolete files only in the three directories replaced in full.
for (const name of trees) writeFileSync(join(target, name, '.wh..wh..opq'), '', {flag: 'wx'});
