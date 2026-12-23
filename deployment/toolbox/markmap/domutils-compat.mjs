// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// css-select 5 still uses the former adapter exports. Keep the 4.1.2 algorithms.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

assert.equal(process.argv.length, 3, 'Expected one installed domutils directory');
const root = process.argv[2];
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
assert.equal(manifest.name, 'domutils');
assert.equal(manifest.version, '4.1.2');
const expected = {
  js: '8833c2c735d646f1e60989bad8a9fb7fcfc482bafd0333a44b19763b112bc8fa',
  'd.ts': '4fab05caaea7e6cad9a2a9eeed49f38be2dcd0eca8a92a72f340413234e253fc',
};
const changes = [];
for (const [ext, digest] of Object.entries(expected)) {
  const name = join(root, 'dist', 'index.' + ext);
  const legacy = 'export { isTag, isCDATA, isText, isComment, isDocument, hasChildren } from "domhandler";\n'
    + (ext === 'js'
      ? 'export function findOneChild(test, nodes) { return nodes.find(test); }\n'
      : 'export declare function findOneChild<T>(test: (n: T) => boolean, nodes: T[]): T | undefined;\n');
  const current = readFileSync(name, 'utf8');
  const original = current.startsWith(legacy) ? current.slice(legacy.length) : current;
  assert.equal(createHash('sha256').update(original).digest('hex'), digest, name);
  if (current === original) changes.push([name, legacy + original]);
}
// Replacing the directory entry avoids modifying a hard-linked pnpm cache file.
for (const [name, content] of changes) {
  const temp = name + '.utilibre-' + process.pid;
  writeFileSync(temp, content, { flag: 'wx' });
  renameSync(temp, name);
}
