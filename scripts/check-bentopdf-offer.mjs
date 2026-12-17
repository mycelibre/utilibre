// Offline only. Compare snapshots of both source offers and prepare a review copy.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants, copyFileSync, createReadStream, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sha = data => createHash('sha256').update(data).digest('hex');
const toolbox = fileURLToPath(new URL('../deployment/toolbox/', import.meta.url));
const trial = JSON.parse(readFileSync(join(toolbox, 'signature-review/trial-evidence-2026-12-16.json')));
const previousIndex = 'ce1680ccd18ab0384cc9702f165ebe299f7f6cdb671a5e10fbf4e6abe8faa341';

export function mergeBentoEntry(reference, proposed, previous) {
  const prior = reference.split('\n');
  const next = proposed.split('\n');
  assert.equal(prior.length, next.length);
  const changes = prior.flatMap((line, i) => line === next[i] ? [] : [i]);
  assert.equal(changes.length, 1, 'Expected one changed row in the staged source index');
  const i = changes[0];
  const old = prior[i];
  assert.ok(old.startsWith('<li><p lang="en">BentoPDF 2.8.11-p1 '));
  assert.ok(next[i].startsWith('<li><p lang="en">BentoPDF 2.8.11-p2 '));
  const result = previous.split('\n');
  assert.equal(result.filter(line => line.includes('BentoPDF 2.8.11-')).length, 1);
  assert.equal(result.filter(line => line === old).length, 1, 'Unexpected current BentoPDF row');
  result[result.indexOf(old)] = next[i];
  return result.join('\n');
}

async function verified(file, expected) {
  assert.ok(lstatSync(file).isFile());
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  assert.equal(hash.digest('hex'), expected, 'Unexpected bytes in ' + file);
}

async function prepare([before, offer, out]) {
  assert.equal(process.getuid(), 65534);
  assert.deepEqual(Object.keys(networkInterfaces()).filter(i => i !== 'lo'), []);
  for (const dir of [before, offer, out]) {
    assert.ok(dir.startsWith('/var/tmp/codex/') && !dir.includes('..'));
  }
  assert.equal(realpathSync(join(out, '..')), join(out, '..'));
  assert.equal(trial.activationApproved, false);
  const { filename, archiveSha256, indexSha256 } = trial.sourceOffer;
  const license = 'bentopdf-LICENSE.txt';
  const licenseHash = '8486a10c4393cee1c25392769ddd3b2d6c242d6ec7928e1414efff7dfb2f07ef';
  assert.equal(filename, 'bentopdf-utilibre-2.8.11-p2.tar.gz');
  await verified(join(before, 'bentopdf-utilibre.tar.gz'), '66aae17db510573941672c458aa022e6f78a96f5b1ab071128ad6ae09d14e7f1');
  await verified(join(before, license), licenseHash);
  await verified(join(offer, filename), archiveSha256);
  await verified(join(offer, license), licenseHash);
  const reference = readFileSync(join(toolbox, 'source-index.html'), 'utf8');
  const previous = readFileSync(join(before, 'index.html'), 'utf8');
  const proposed = readFileSync(join(offer, 'index.html'), 'utf8');
  assert.equal(sha(reference), 'eced3f29ac9fc2f27c4ea167361911aff24b9e2e5659d5c1898907b4fb051379');
  assert.equal(sha(previous), previousIndex);
  assert.equal(sha(proposed), indexSha256);
  const merged = mergeBentoEntry(reference, proposed, previous);
  assert.equal(merged.split(filename).length, 3);
  mkdirSync(out, { mode: 0o700 });
  for (const [file, hash] of [[filename, archiveSha256], [license, licenseHash]]) {
    copyFileSync(join(offer, file), join(out, file), constants.COPYFILE_EXCL);
    await verified(join(out, file), hash);
  }
  writeFileSync(join(out, 'index.html'), merged, { flag: 'wx' });
  console.log(JSON.stringify({ previousIndex, mergedIndex: sha(merged), archiveSha256, reviewOnly: true }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  assert.equal(process.argv.length, 5, 'Expected snapshot, staged offer and new output directory');
  await prepare(process.argv.slice(2));
}
