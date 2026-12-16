// Reviewed, prebuilt static assets. Builds never fetch upstream scripts,
// trust lists or a WASM binary at runtime.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath, URL } from 'node:url';

const archive = new URL('../credentials-assets.tar.gz', import.meta.url);
const dest = new URL('../public/credentials/', import.meta.url);
const expected = (await readFile(new URL(archive.href + '.sha256'), 'utf8')).trim().split(/\s/)[0];
const input = await readFile(archive);
if (createHash('sha256').update(input).digest('hex') !== expected) throw new Error('Unreviewed Verify archive');
await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });
execFileSync('tar', ['-xzf', '-', '-C', fileURLToPath(dest)], { input });
