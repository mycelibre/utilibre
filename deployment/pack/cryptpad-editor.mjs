// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

// Provenance check only. Security review and the native editor drill remain separate.
const integrity = 'sha512-Yj4vTHX5YxHwc48gNqUqTm+KLkRr9tuyb4O2VIABu4oKHWRNVIdLdy6vUNe/XNx+RiTavMejfA1MVOU/MxLjqQ==';
const expectedTree = '4757ee2bf8aeb32f0b1591c496039bf95c8af3a75880e7f85041be241b1ef968';
function requireMatch(ok) {
  if (!ok) throw Error('CryptPad editor differs from the reviewed FOSS source. Hold promotion.');
}

export function treeDigest(root) {
  const sha = createHash('sha256');
  function visit(relative) {
    const path = join(root, relative);
    const st = lstatSync(path);
    if (st.isDirectory()) {
      for (const entry of readdirSync(path).sort()) visit(join(relative, entry));
    } else {
      requireMatch(st.isFile());
      const digest = createHash('sha256').update(readFileSync(path)).digest('hex');
      sha.update(JSON.stringify([relative, digest]));
    }
  }
  visit('');
  return sha.digest('hex');
}

export function checkIdentity(manifest, lock, installed, published) {
  const spec = manifest.dependencies?.ckeditor;
  const entry = lock.packages?.['node_modules/ckeditor'];
  requireMatch(['npm:ckeditor4@~4.22.1', 'npm:ckeditor4@4.22.1'].includes(spec)
    && lock.packages?.['']?.dependencies?.ckeditor === spec
    && entry?.version === '4.22.1'
    && entry.name === 'ckeditor4'
    && entry.resolved === 'https://registry.npmjs.org/ckeditor4/-/ckeditor4-4.22.1.tgz'
    && entry.integrity === integrity && installed === expectedTree && published === expectedTree);
}

export function validateEditor(root) {
  const json = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
  checkIdentity(json('package.json'), json('package-lock.json'),
    treeDigest(join(root, 'node_modules/ckeditor')), treeDigest(join(root, 'www/components/ckeditor')));
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw Error('Provide the isolated CryptPad staging root');
  validateEditor(process.argv[2]);
  console.log('Both CryptPad editor trees match the upstream reference.');
}
