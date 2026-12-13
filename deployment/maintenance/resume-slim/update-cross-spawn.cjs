const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = '/app';
const tree = path.join(app, 'node_modules/.pnpm');
const oldVersion = '7.0.6';
const newVersion = '7.1.1';
const oldSlot = `cross-spawn@${oldVersion}`;
const newSlot = `cross-spawn@${newVersion}`;
const from = '/review/cross-spawn';
const manifest = dir => JSON.parse(fs.readFileSync(path.join(dir, 'package.json')));
const oldDirectory = path.join(tree, oldSlot);
const newDirectory = path.join(tree, newSlot);
const source = path.join(oldDirectory, 'node_modules/cross-spawn');
const target = path.join(newDirectory, 'node_modules/cross-spawn');
const { integrity, previousIntegrity } = JSON.parse(fs.readFileSync('/review/npm.json'));
assert.equal(manifest(source).version, oldVersion);
assert.equal(manifest(from).version, newVersion);
assert.deepEqual(manifest(source).dependencies, manifest(from).dependencies);
const owner = fs.statSync(source);
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.cpSync(from, target, { recursive: true });
for (const item of ['', ...fs.readdirSync(target, { recursive: true })]) {
  fs.chownSync(path.join(target, item), owner.uid, owner.gid);
}
for (const name of Object.keys(manifest(target).dependencies)) {
  const previous = path.join(oldDirectory, 'node_modules', name);
  const link = path.join(newDirectory, 'node_modules', name);
  fs.symlinkSync(fs.readlinkSync(previous), link);
  const stat = fs.lstatSync(previous);
  fs.lchownSync(link, stat.uid, stat.gid);
  assert.equal(fs.realpathSync(previous), fs.realpathSync(link));
}
fs.rmSync(oldDirectory, { recursive: true });

function relink(directory) {
  let count = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filepath = path.join(directory, entry.name);
    if (entry.isDirectory()) count += relink(filepath);
    if (!entry.isSymbolicLink() || entry.name !== 'cross-spawn') continue;
    const previous = fs.readlinkSync(filepath);
    if (!previous.includes(`${oldSlot}/`)) continue;
    const owner = fs.lstatSync(filepath);
    fs.unlinkSync(filepath);
    fs.symlinkSync(previous.replace(`${oldSlot}/`, `${newSlot}/`), filepath);
    fs.lchownSync(filepath, owner.uid, owner.gid);
    assert.equal(manifest(filepath).version, newVersion);
    count++;
  }
  return count;
}
assert(relink(app) > 0);

const override = `  cross-spawn@7: ${newVersion}\n`;
for (const file of ['pnpm-lock.yaml', 'node_modules/.pnpm/lock.yaml', 'pnpm-workspace.yaml', 'node_modules/.modules.yaml']) {
  const target = path.join(app, file);
  let text = fs.readFileSync(target, 'utf8');
  if (file.endsWith('lock.yaml')) {
    assert(text.includes(previousIntegrity));
    text = text.replace(previousIntegrity, integrity);
  }
  if (file.endsWith('lock.yaml') || file === 'pnpm-workspace.yaml') {
    assert.equal(text.split('\noverrides:\n').length, 2);
    text = text.replace('\noverrides:\n', `\noverrides:\n${override}`);
  }
  if (file !== 'pnpm-workspace.yaml') {
    assert(text.includes(oldSlot));
    text = text.replaceAll(oldSlot, newSlot).replaceAll(`cross-spawn: ${oldVersion}`, `cross-spawn: ${newVersion}`);
  }
  fs.writeFileSync(target, text);
}
