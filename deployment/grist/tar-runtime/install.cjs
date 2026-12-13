const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { join } = require('node:path');

const root = '/grist';
const tarPath = join(root, 'node_modules/tar');
const lock = require('./package-lock.json');
const selected = lock.packages['node_modules/tar'];
const archive = join(__dirname, 'tar.tgz');

function patch(relativePath, sha256, pairs) {
  const file = join(root, relativePath);
  let contents = fs.readFileSync(file, 'utf8');
  assert.equal(createHash('sha256').update(contents).digest('hex'), sha256, relativePath);
  for (const [before, after] of pairs) {
    assert.equal(contents.split(before).length, 2, relativePath);
    contents = contents.replace(before, after);
  }
  fs.writeFileSync(file, contents);
}

assert.equal(require(join(root, 'package.json')).version, '1.7.21');
assert.equal(require(join(tarPath, 'package.json')).version, '7.5.21');
assert.equal(selected.resolved, `https://registry.npmjs.org/tar/-/tar-${selected.version}.tgz`);
assert.equal('sha512-' + createHash('sha512').update(fs.readFileSync(archive)).digest('base64'), selected.integrity);

patch('_build/app/server/lib/bootstrapFullEdition.js',
  '7a4219f57e263296cd2016b84bba619e7fdd48c93a11d3cdf2903fe3148596db',
  [['await tar.x({ file: tarball, cwd: stagingDir });',
    'await tar.extract({ file: tarball, cwd: stagingDir });']]);

patch('node_modules/@gristlabs/sqlite3/deps/extract.js',
  'fc6f8d19582a8961989f82c3f2b4f85a6c0f270b4fd80ba92eae6eb333fa0d90',
  [['tar.extract({\n    sync: true,', 'tar.extractSync({']]);

// Keep node-gyp's streaming checksum and feed its output to tar's input API.
// The temporary extraction and checksum verification before install stay intact.
patch('node_modules/node-gyp/lib/install.js',
  'f0a0017fec48692a8eb8922b6eaff8d12f4a4eb1af4e42f23efa3e8797dff2c3',
  [['              tar.extract({\n                strip: 1,',
    '              input => tar.extract({\n                input,\n                strip: 1,']]);

fs.rmSync(tarPath, { recursive: true });
fs.mkdirSync(tarPath);
execFileSync('tar', ['-xzf', archive, '--no-same-owner', '--strip-components=1', '-C', tarPath]);
assert.equal(JSON.parse(fs.readFileSync(join(tarPath, 'package.json'), 'utf8')).version, selected.version);
const tar = require(tarPath);
assert.equal(typeof tar.extract, 'function');
assert.equal(typeof tar.extractSync, 'function');

// Record the updated dependency for each adapted caller.
for (const [file, version] of [
  ['package.json', '7.5.21'],
  ['node_modules/node-gyp/package.json', '^7.5.4'],
  ['node_modules/@gristlabs/sqlite3/package.json', '^7.5.10'],
]) {
  const manifestPath = join(root, file);
  const manifest = fs.readFileSync(manifestPath, 'utf8');
  assert.equal(JSON.parse(manifest).dependencies.tar, version, file);
  const original = '"tar": "' + version + '"';
  assert.equal(manifest.split(original).length, 2, file);
  fs.writeFileSync(manifestPath, manifest.replace(original, `"tar": "${selected.version}"`));
}
