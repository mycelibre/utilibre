// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Supply the fully replayed source tree, verified typescript.js, signed
// Mongoose package tarball and a new private Docker build directory.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

assert.equal(process.argv.length, 6);
const [source, compiler, archive, output] = process.argv.slice(2).map(p => resolve(p));
const read = (file, sha) => {
  const bytes = readFileSync(file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha, file);
  return bytes;
};
read(compiler, '3ae902c92cc44dace175c0e69e13a4b0899f6983c6121d76b9ab8dd5795e7675');
const ts = createRequire(import.meta.url)(compiler);
assert.equal(ts.version, '5.9.3');
const pkg = read(join(source, 'package.json'), '2d99bef4c547b8888fc8f803a31ad5fa1a066d829164227fa91e957988da76fc');
read(join(source, 'pnpm-lock.yaml'), 'c7a4d298820213b985e1310a1571671b61d99173b61955a7c0f589c0d58e9c12');
const moduleSource = read(join(source, 'src/start.ts'), 'f327d01907dc2779fc95ecc83446adfa504a661f3f8cd581639b43f224be8e89');
const mongoose = read(archive, '2ff965bf3a433c89422546254c4a11889a8d91ccb8a424c1daf280e0c6b06285');
const result = ts.transpileModule(moduleSource.toString(), {
  compilerOptions: {target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.ESNext, sourceMap:true},
  fileName:'src/start.ts', reportDiagnostics:true,
});
assert.equal(result.diagnostics.length, 0);
const map = JSON.parse(result.sourceMapText);
map.sources = ['../src/start.ts'];
mkdirSync(output, {mode:0o700});
mkdirSync(join(output,'dist'));
for (const [file, value] of Object.entries({
  'package.json':pkg, 'mongoose.tgz':mongoose,
  'dist/start.js':result.outputText, 'dist/start.js.map':JSON.stringify(map),
})) writeFileSync(join(output, file), value, {flag:'wx', mode:0o644});
