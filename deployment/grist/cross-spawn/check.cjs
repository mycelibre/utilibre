const assert = require('node:assert/strict');
const path = require('node:path');

const root = process.argv[2] || '/grist';
const pkg = path.join(root, 'node_modules/cross-spawn');
assert.equal(require(path.join(pkg, 'package.json')).version, '7.1.1');
const result = require(pkg).sync(process.execPath, ['-p', '6 * 7'], {encoding: 'utf8'});
assert.ok(!result.error);
assert.equal(result.status, 0);
assert.equal(result.stdout.trim(), '42');
