// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Upstream node-tar v8.2.3, commit 25e6983ca08a87a91b7500945848e73a97128073.
// Keep these independent of the generated locks and of the separate tar 7 backport.
const version = '8.2.3';
const integrity = 'sha512-we+Kl9CewW7UKfWyucbG0RaTM19pAroyV7nb1+/nW39rv04rj3Re08IAdsSACxGDbQLWbwTDuToWT0nWVJHBeQ==';
const sha256 = '6daf1985a393659648aa9a3a7d845fb5157f88cb511437a943008ccecae65ea8';
const url = 'https://registry.npmjs.org/tar/-/tar-' + version + '.tgz';
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const json = file => JSON.parse(read(file));

for (const dir of ['kuma-libraries', 'kuma-256-libraries', '../grist/tar-runtime']) {
  test(dir + ' pins the reviewed tar bytes in its manifest and its only tar lock entry', () => {
    const { packages } = json(dir + '/package-lock.json');
    assert.equal(json(dir + '/package.json').dependencies.tar, version);
    assert.equal(packages[''].dependencies.tar, version);
    assert.deepEqual(Object.keys(packages).filter(key => key.endsWith('node_modules/tar')), ['node_modules/tar']);
    const entry = packages['node_modules/tar'];
    assert.equal(entry.version, version);
    assert.equal(entry.integrity, integrity);
    assert.equal(entry.resolved, url);
    assert.equal(entry.engines.node, '>=22');
    assert.deepEqual(Object.keys(entry.dependencies ?? {}), []);
  });
}

test('Grist Yarn, runtime and preparation hashes refer to the same tar release', () => {
  const dir = '../grist/js-dependencies/';
  const app = json(dir + 'package.json');
  assert.equal(app.dependencies.tar, version);
  assert.equal(app.resolutions.tar, version);
  const pin = json(dir + 'inputs.json').inheritedTar;
  assert.equal(pin.version, version);
  assert.equal(pin.integrity, integrity);
  assert.equal(pin.resolved, url);
  const entries = read(dir + 'yarn.lock').split('\n\n').filter(entry => entry.startsWith('tar@'));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].trim(), [
    'tar@' + version + ', tar@^7.5.10, tar@^7.5.4:',
    '  version "' + version + '"',
    '  resolved "https://registry.yarnpkg.com/tar/-/tar-' + version + '.tgz#54d6fde0312d65bab87a56acc68620af89559e4d"',
    '  integrity ' + integrity,
  ].join('\n'));
  const prepare = read(dir + 'prepare-source.sh');
  for (const name of ['package.json', 'yarn.lock']) {
    const digest = createHash('sha256').update(read(dir + name)).digest('hex');
    assert.ok(prepare.split('\n').includes('check "$here/' + name + '" ' + digest));
  }
});

test('Kuma verifies the same tar archive before replacing the app and npm copies', () => {
  const file = read('../community/Dockerfile.kuma-2513');
  assert.ok(file.includes('ADD ' + url + ' /tmp/kuma-tar.tgz'));
  assert.ok(file.includes(sha256 + '  kuma-tar.tgz'));
  const verified = file.indexOf('sha256sum -c -');
  assert.ok(verified > file.indexOf(sha256));
  const app = file.slice(verified).match(/for package in ([^;\n]+); do .*\n\s*replace_package "\$package" "\/app\/node_modules\/\$package"/);
  assert.ok(app && app[1].split(/\s+/).includes('tar'), 'application replacement must include tar');
  assert.ok(file.indexOf('replace_package tar /usr/local/lib/node_modules/npm/node_modules/tar') > verified);
  for (const name of ['check-kuma-libraries.cjs', 'check-kuma-256.cjs', 'Dockerfile.kuma-runtime']) {
    assert.ok(read(name).split('\n').some(line => line.includes('/tar/package.json') && line.includes(version) ||
      line.includes('/reviewed-tar/package.json') && line.includes(version)));
  }
});

test('Wishlist override, workspace and pnpm resolution pin one archive', () => {
  const added = read('../wishlist/release-0.70.0.patch').split('\n').filter(line => line.startsWith('+'));
  const pins = added.filter(line => /^\+\s+tar(?:@7)?: /.test(line)).map(line => line.trimEnd().split(' ').at(-1));
  assert.deepEqual(pins, [version, version, version]);
  const slot = added.indexOf('+  tar@' + version + ':');
  assert.ok(slot >= 0);
  assert.equal(added[slot + 1], '+    resolution: {integrity: ' + integrity + '}');
  assert.ok(added.includes('+  tar@' + version + ': {}'));
});
