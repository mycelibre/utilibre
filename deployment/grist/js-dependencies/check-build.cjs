// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Run from the prepared Grist root with NODE_PATH="$PWD/_build".
const assert = require('node:assert/strict');
const {mkdtemp, readFile, rm, writeFile} = require('node:fs/promises');
const {createRequire} = require('node:module');
const {tmpdir} = require('node:os');
const {resolve, join} = require('node:path');
const {Readable} = require('node:stream');
const {buffer} = require('node:stream/consumers');
const test = require('node:test');

const app = createRequire(resolve('package.json'));
const {unpackTarArchive} = app('./_build/app/server/lib/Archive.js');
const tar = app('tar-stream');

test('skipping a large TAR entry still delivers the next Node readable', {timeout: 5000}, async () => {
  const pack = tar.pack();
  pack.entry({name: 'skip'}, Buffer.alloc(512 * 1024));
  pack.entry({name: 'keep'}, 'second entry');
  pack.finalize();
  const names = [];
  let kept;
  // Grist drains entries even when the callback rejects. Assert outside it.
  await unpackTarArchive(Readable.from([await buffer(pack)]), async ({path, data, size}) => {
    names.push(path);
    if (path === 'keep') kept = [data instanceof Readable, size, (await buffer(data)).toString()];
  });
  assert.deepEqual(names, ['skip', 'keep']);
  assert.deepEqual(kept, [true, 12, 'second entry']);
});

test('rejects a truncated TAR header', {timeout: 5000}, async () => {
  await assert.rejects(unpackTarArchive(Readable.from([Buffer.alloc(10)]), async () => {}), /unexpected end/i);
});

test('compiled ActiveDoc loads the asynchronous file reader and it reads a real PNG', async t => {
  const compiled = await readFile('_build/app/server/lib/ActiveDoc.js', 'utf8');
  assert.match(compiled, /require\("image-size\/fromFile"\)/);
  assert.match(compiled, /\.imageSizeFromFile\)\(fileData\.absPath\)/);
  const {imageSizeFromFile} = app('image-size/fromFile');
  const dir = await mkdtemp(join(tmpdir(), 'grist-image-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const path = join(dir, 'pixel.png');
  await writeFile(path, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
  const {width, height, type} = await imageSizeFromFile(path);
  assert.deepEqual([width, height, type], [1, 1, 'png']);
  await writeFile(path, 'invalid');
  await assert.rejects(imageSizeFromFile(path));
});
