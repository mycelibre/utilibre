// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Generate a fresh, private build context. No build, rollout or ledger update.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

export const parent = 'sha256:613f8a9714ffa7c4d3c4435737c0cbb4ad1781131e47b1ca35e7d67b9be1cb2f';
const tag = 'utilibre-node:security-20261222-2034-community-uptime-kuma';
const pins = [
  {
    "name": "mssql",
    "version": "12.8.9",
    "previous": "12.0.0",
    "location": "mssql",
    "integrity": "sha512-2IKRzyJ5qxGJWiKuEHnIdqhcaJYe5gzWXKjHowIa9sw5eEhIz9nMwoxV7Sxg0f2WYpq0gBY/EJGuRxCO49KIsA==",
    "tarball": "https://registry.npmjs.org/mssql/-/mssql-12.8.9.tgz"
  },
  {
    "name": "tedious",
    "version": "20.4.1",
    "previous": "19.2.2",
    "location": "tedious",
    "integrity": "sha512-6PwHbFQMu8Pxqyj8uF/LhteO6O1tT2g+WUs/XQPACVAzaxEpdtJWvpTPGNorljH0ye6wMbOuPaCaN8on4WjGaQ==",
    "tarball": "https://registry.npmjs.org/tedious/-/tedious-20.4.1.tgz"
  },
  {
    "name": "@tediousjs/connection-string",
    "version": "1.1.2",
    "previous": "0.6.0",
    "location": "@tediousjs/connection-string",
    "integrity": "sha512-5/cyQUgWyCLYePCYY/esmDqeglU57S3sdTOqcYI4xA9cejMGjqICfEAUgALjDJ/JFN5RRXA4SYjFZ0q24b2HYA==",
    "tarball": "https://registry.npmjs.org/@tediousjs/connection-string/-/connection-string-1.1.2.tgz"
  },
  {
    "name": "@types/node",
    "version": "22.20.8",
    "previous": null,
    "location": "tedious/node_modules/@types/node",
    "integrity": "sha512-HIbu2jGjtyPQptTmB/D/rtGXwdz5ZRxQ9AkMJCT/t7jNNg/+91X+pOBGV9/PC1Qt78QXrnptUfkssoDQyWgsAA==",
    "tarball": "https://registry.npmjs.org/@types/node/-/node-22.20.8.tgz"
  }
];

function original(file, sha256) {
  const src = readFileSync(new URL('../security-20261207/kuma-app-deps/' + file, import.meta.url));
  assert.equal(createHash('sha256').update(src).digest('hex'), sha256, 'Recheck the shared installer');
  return src;
}

export function inputs(image) {
  assert.equal(image, parent, 'Kuma image changed. Reassess the driver graph.');
  return {
    'prepare.mjs': original('prepare.mjs', '0c7401cc951d658a5ae7f31698687b2863fdf78f42d9650c683e0085b27e5c9e'),
    'install.cjs': Buffer.concat([
      original('install.cjs', '9d69e3f31c38528a4935df4d417ba461564fe3daf7989ca41d8ae7dc98a621a6'),
      readFileSync(new URL('lock.cjs', import.meta.url)),
    ]),
    'packages.json': JSON.stringify(pins, null, 2),
    Dockerfile: ['FROM ' + tag, 'USER root',
      'RUN --mount=type=bind,target=/updates,readonly node /updates/install.cjs', 'USER 1000', ''].join('\n'),
  };
}

if (import.meta.main) {
  assert.equal(process.argv.length, 2);
  const root = realpathSync(process.env.TMPDIR || '.');
  assert.ok(root.startsWith('/var/tmp/codex/'), 'Use private disk-backed scratch');
  const current = execFileSync('docker', ['image', 'inspect', tag, '--format', '{{.Id}}'],
    {encoding:'utf8', timeout:10000}).trim();
  const files = inputs(current);
  const dir = mkdtempSync(join(root, 'kuma-driver-'));
  for (const [file, contents] of Object.entries(files)) writeFileSync(join(dir, file), contents, {flag:'wx', mode:0o600});
  const context = join(dir, 'context');
  execFileSync(process.execPath, [join(dir, 'prepare.mjs'), context], {timeout:90000});
  console.log(context);
}
