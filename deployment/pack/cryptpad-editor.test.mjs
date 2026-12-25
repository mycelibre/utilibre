// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkIdentity, treeDigest} from './cryptpad-editor.mjs';

test('CryptPad editor requires the upstream alias, archive and both reviewed component trees', () => {
  const tree = '4757ee2bf8aeb32f0b1591c496039bf95c8af3a75880e7f85041be241b1ef968';
  const manifest = {dependencies:{ckeditor:'npm:ckeditor4@~4.22.1'}};
  const entry = {
    name:'ckeditor4', version:'4.22.1',
    resolved:'https://registry.npmjs.org/ckeditor4/-/ckeditor4-4.22.1.tgz',
    integrity:'sha512-Yj4vTHX5YxHwc48gNqUqTm+KLkRr9tuyb4O2VIABu4oKHWRNVIdLdy6vUNe/XNx+RiTavMejfA1MVOU/MxLjqQ==',
  };
  const lock = {packages:{'':structuredClone(manifest), 'node_modules/ckeditor':entry}};
  checkIdentity(manifest, lock, tree, tree);
  for (const prop of Object.keys(entry)) {
    const changed = structuredClone(lock);
    changed.packages['node_modules/ckeditor'][prop] = 'substitute';
    assert.throws(() => checkIdentity(manifest, changed, tree, tree), /Hold promotion/);
  }
  assert.throws(() => checkIdentity(manifest, lock, 'other', tree));
  assert.throws(() => checkIdentity(manifest, lock, tree, 'other'));
  manifest.dependencies.ckeditor = 'npm:ckeditor4@4.25.2';
  assert.throws(() => checkIdentity(manifest, lock, tree, tree));
});

test('Editor identity covers licenses, filenames and plugins and refuses symlinks', t => {
  const root = mkdtempSync(join(tmpdir(), 'editor-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  writeFileSync(join(root, 'LICENSE.md'), 'example');
  const before = treeDigest(root);
  writeFileSync(join(root, 'LICENSE.md'), 'changed');
  assert.notEqual(treeDigest(root), before);
  const updated = treeDigest(root);
  writeFileSync(join(root, 'plugin.js'), '');
  assert.notEqual(treeDigest(root), updated);
  symlinkSync('LICENSE.md', join(root, 'link'));
  assert.throws(() => treeDigest(root));
});
