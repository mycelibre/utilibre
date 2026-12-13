// The node_modules children below identity and msal-node have independent pins.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const semver = require('/app/node_modules/semver');
const packages = require('./packages.json');
const root = '/app/node_modules';
assert.equal(require('/app/package.json').version, '2.5.13');
for (const { name, version, previous, location, integrity } of packages) {
    const dst = path.join(root, location);
    const archive = path.join(__dirname, name.split('/').pop() + '.tgz');
    assert.equal('sha512-' + createHash('sha512').update(fs.readFileSync(archive)).digest('base64'), integrity);
    if (previous === null) {
        assert(!fs.existsSync(dst), location);
        fs.mkdirSync(dst, { recursive: true });
    } else {
        const old = JSON.parse(fs.readFileSync(path.join(dst, 'package.json')));
        assert.equal(old.name, name);
        assert.equal(old.version, previous);
        for (const child of fs.readdirSync(dst)) {
            if (child !== 'node_modules') fs.rmSync(path.join(dst, child), { recursive: true });
        }
    }
    execFileSync('tar', ['-xzf', archive, '--no-same-owner', '--strip-components=1', '-C', dst]);
    const pkg = JSON.parse(fs.readFileSync(path.join(dst, 'package.json')));
    assert.equal(pkg.name, name);
    assert.equal(pkg.version, version);
}
function checkDependencies(location) {
    const dir = path.join(root, location);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json')));
    if (pkg.engines?.node) assert(semver.satisfies(process.version, pkg.engines.node), location);
    for (const [name, range] of Object.entries(pkg.dependencies || {})) {
        const candidates = require('node:module').createRequire(path.join(dir, 'package.json')).resolve.paths(name);
        const child = candidates.map(base => path.join(base, name, 'package.json')).find(file => fs.existsSync(file));
        assert(child && semver.satisfies(JSON.parse(fs.readFileSync(child)).version, range), location + ' requires ' + name + '@' + range);
    }
}
for (const { location } of packages) checkDependencies(location);
checkDependencies('tedious');
