const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');

const plan = require('/input/plan.json');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
assert.equal(require('/grist/package.json').version, '1.7.21');
for (const item of plan) {
  assert.equal(fs.realpathSync(item.path), item.path);
  assert.equal(read(item.path + '/package.json').version, item.previous);
}

const qsReference = createRequire('/grist/node_modules/body-parser/node_modules/qs/package.json');
assert.equal(qsReference('./package.json').version, '6.16.2');
const qsDependencies = ['side-channel', 'es-define-property'];
const qsRoots = qsDependencies.map(dep => {
  const resolved = qsReference.resolve(dep);
  const marker = '/node_modules/' + dep + '/';
  assert(resolved.includes(marker));
  return resolved.slice(0, resolved.lastIndexOf(marker)+marker.length-1);
});

for (const { path: target, package: name, new: version } of plan) {
  const source = '/input/modules/' + name + '-' + version;
  for (const entry of fs.readdirSync(target)) {
    if (entry !== 'node_modules') fs.rmSync(path.join(target, entry), { recursive: true });
  }
  fs.cpSync(source, target, { recursive: true });
  assert.equal(read(target + '/package.json').version, version);
  if (name === 'qs') {
    const local = path.join(target, 'node_modules');
    fs.mkdirSync(local, { recursive: true });
    qsDependencies.forEach((dep, i) => {
      const current = path.join(local, dep);
      fs.rmSync(current, { recursive: true, force: true });
      fs.symlinkSync(qsRoots[i], current);
      assert.equal(createRequire(target+'/package.json').resolve(dep), qsReference.resolve(dep));
    });
  }
}
