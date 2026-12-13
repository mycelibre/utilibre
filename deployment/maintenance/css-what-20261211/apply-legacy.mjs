import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
assert.equal(process.argv.length, 3);
const target = resolve(process.argv[2]);
const pkg = JSON.parse(readFileSync(join(target, 'package.json')));
const { compiled } = JSON.parse(readFileSync(join(here, 'implementation.json')));
assert.equal(pkg.version, '6.2.2');
assert.equal(pkg.main, 'lib/commonjs/index.js');
assert.equal(pkg.module, 'lib/es/index.js');

const digest = value => createHash('sha256').update(value).digest('hex');
const files = Object.entries(compiled).filter(([relative]) =>
  relative.startsWith('commonjs/') || existsSync(join(target, 'lib/es')));
const updates = files.map(([relative, row]) => {
  const dst = join(target, 'lib', relative);
  const previous = digest(readFileSync(dst));
  assert([row.baselineSHA256, row.patchedSHA256].includes(previous), dst);
  const contents = readFileSync(join(here, relative));
  assert.equal(digest(contents), row.patchedSHA256);
  return { dst, contents, previous, patched: row.patchedSHA256 };
});

for (const { dst, contents, previous, patched } of updates) {
  if (previous !== patched) writeFileSync(dst, contents);
}
