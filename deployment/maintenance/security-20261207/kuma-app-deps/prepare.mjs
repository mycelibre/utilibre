// Prepare a fresh Docker context. No npm lifecycle scripts run.
import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2];
assert(directory && process.argv.length === 3, 'Supply a new build context directory');
await mkdir(directory, { mode: 0o700 });
const registry = 'https://registry.npmjs.org/';
async function get(url) {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
    assert(response.ok, String(url));
    return response;
}
const { keys } = await (await get(registry + '-/npm/v1/keys')).json();
const packages = JSON.parse(await readFile(new URL('./packages.json', import.meta.url)));
for (const { name, version, integrity } of packages) {
    const pkg = await (await get(registry + encodeURIComponent(name) + '/' + version)).json();
    assert.equal(pkg.name, name);
    assert.equal(pkg.version, version);
    assert.equal(pkg.dist.integrity, integrity);
    const authenticated = pkg.dist.signatures.some(({ keyid, sig }) => {
        const key = keys.find(k => k.keyid === keyid && (!k.expires || Date.parse(k.expires) > Date.now()));
        return key && verify('sha256', Buffer.from(name + '@' + version + ':' + integrity),
            createPublicKey({ format: 'der', type: 'spki', key: Buffer.from(key.key, 'base64') }),
            Buffer.from(sig, 'base64'));
    });
    assert(authenticated, name);
    assert.equal(new URL(pkg.dist.tarball).origin, new URL(registry).origin);
    const bytes = Buffer.from(await (await get(pkg.dist.tarball)).arrayBuffer());
    assert.equal('sha512-' + createHash('sha512').update(bytes).digest('base64'), integrity);
    await writeFile(join(directory, name.split('/').pop() + '.tgz'), bytes);
}
for (const name of ['Dockerfile', 'packages.json', 'install.cjs']) {
    await copyFile(new URL(name, import.meta.url), join(directory, name));
}
