// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {Script} from 'node:vm';
import {inputs, parent} from './prepare.mjs';

test('Kuma driver refuses a different parent before preparing any archive', () => {
  assert.throws(() => inputs('sha256:' + '0'.repeat(64)), /image changed/);
});

test('Kuma driver pins a compatible pair and confines the type change to tedious', () => {
  const files = inputs(parent);
  const graph = JSON.parse(files['packages.json']);
  assert.deepEqual(graph.map(p => [p.location, p.previous, p.version]), [
    ['mssql','12.0.0','12.8.9'], ['tedious','19.2.2','20.4.1'],
    ['@tediousjs/connection-string','0.6.0','1.1.2'],
    ['tedious/node_modules/@types/node',null,'22.20.8'],
  ]);
  for (const p of graph) {
    assert.match(p.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/);
    assert.equal(p.tarball, 'https://registry.npmjs.org/' + p.name + '/-/' + p.name.split('/').at(-1) + '-' + p.version + '.tgz');
  }
  new Script(files['install.cjs'].toString());
});
