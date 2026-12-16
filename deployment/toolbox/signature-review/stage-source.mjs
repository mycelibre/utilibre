// Copy only declared source and build inputs into the disposable source offer.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { networkInterfaces } from 'node:os';

const [work, repo] = process.argv.slice(2);
assert.match(work, /^\/var\/tmp\/codex\/bento-[\w-]+(?:\/candidate)?$/);
assert.equal(process.getuid(), 65534);
assert.deepEqual(Object.keys(networkInterfaces()).filter(i => i !== 'lo'), []);
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const target = path.join(work, 'work/offer');
const base = path.join(work, 'work');
const input = filename => path.join(work, 'in', filename);
const file = filename => path.join(base, filename);
const temp = fs.mkdtempSync(path.join(process.env.TMPDIR, 'source-'));
const title = 'bentopdf-utilibre-2.8.11-p2';
const archive = title + '.tar.gz';
const pack = path.join(temp, title);
const install = (src, destination) => {
  assert.ok(fs.lstatSync(src).isFile());
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(src, destination, fs.constants.COPYFILE_EXCL);
};

assert.equal(hash(input('source.tar')), '23f879dd35051a84809287642d93bb19f3b0a595c8a39aab98570d3dba7a20c4');
assert.equal(hash(input('hyper-source.tar.gz')), '562522f3acdb6ce85d3b355526a6ba433cdfc2ccc32ec5d16bc8d7a9d9d42be2');
assert.equal(hash(file('source/package-lock.json')), 'af2cd0cd7120feaac6abedcef8e9e7a33917668cb867eb8457f8b6eb299b13c2');
assert.equal(hash(file('trial-site/LICENSE')), '8486a10c4393cee1c25392769ddd3b2d6c242d6ec7928e1414efff7dfb2f07ef');
assert.deepEqual(JSON.parse(fs.readFileSync(file('trial-site/config.json'))), { disabledTools: [] });
assert.ok(fs.statSync(file('docs-source/docs/.vitepress/dist/index.html')).isFile());
const index = path.join(repo, 'deployment/toolbox/source-index.html');
assert.equal(hash(index), 'eced3f29ac9fc2f27c4ea167361911aff24b9e2e5659d5c1898907b4fb051379');
const proposed = fs.readFileSync(index, 'utf8')
  .replaceAll('BentoPDF 2.8.11-p1', 'BentoPDF 2.8.11-p2')
  .replaceAll('bentopdf-utilibre.tar.gz?revision=f638f8e-20261111', archive)
  .replace('EN/ES OCR, PDF engines and fonts served locally; signature validation is disabled.',
    'OCR, PDF processing and signature checks run locally. Trust depends on the public certificate you select.')
  .replace('OCR EN/ES, motores PDF y fuentes servidos localmente; la validación de firmas está desactivada.',
    'El OCR, el procesamiento de PDF y la revisión de firmas se ejecutan localmente. La confianza depende del certificado público que elijás.');
assert.equal(proposed.split(archive).length, 3);
assert.ok(!proposed.includes('BentoPDF 2.8.11-p1') && !proposed.includes('signature validation is disabled'));
assert.ok(!fs.existsSync(target));
for (const filename of ['source.tar', 'hyper-source.tar.gz']) install(input(filename), path.join(pack, filename));
for (const filename of ['package-lock.json','package.json','src/pages/validate-signature-pdf.html',
    'public/locales/en/tools.json','public/locales/es/tools.json']) {
  install(file('source/' + filename), path.join(pack, 'modified', filename));
}
for (const name of ['build-offline.mjs', 'airgap-offline.mjs']) install(file(name), path.join(pack, 'generated', name));
const toolbox = 'deployment/toolbox/';
const harness = toolbox + 'signature-review/';
const maintenance = 'deployment/maintenance/releases-20261111/';
const example = 'portal/public/examples/';
const copyRepo = name => install(path.join(repo, name), path.join(pack, name));
for (const name of ['LICENSE','portal/package.json','portal/package-lock.json']) copyRepo(name);
for (const name of ['README.md','collect-alpine.mjs','collect-candidate.sh','run-candidate.sh','run-alpine.sh',
  'stage-source.sh','stage-source.mjs','fixtures.mjs','check-page.mjs','check-workflows.mjs','prepare-candidate.mjs',
  'trust-copy.patch','forge-1.4.5.patch','check.mjs','review.sh']) copyRepo(harness + name);
for (const [prefix, files] of [
  [maintenance, ['bentopdf-dependencies.patch','bentopdf-release.json']],
  [toolbox, ['build-bentopdf.mjs','prepare-bentopdf-airgap.mjs','prepare-bentopdf-seo.mjs',
    'bentopdf-runtime-lock.json','nginx.conf','security-offline.conf','check-pdf-tools.mjs','pdf-parser-input.mjs','pdf-parser-input.json']],
  [example, ['scan-en.pdf','scan-es.pdf','pdf-en-a.pdf','pdf-en-b.pdf']],
]) {
  for (const name of files) install(input(name), path.join(pack, prefix, name));
}
copyRepo(toolbox + 'source-index.html');
for (const name of ['node-forge/package.json','node-forge/LICENSE']) {
  install(file('source/node_modules/' + name), path.join(pack, 'dependencies', name));
}
fs.writeFileSync(path.join(pack, 'BUILD.txt'), [
  'Utilibre BentoPDF 2.8.11-p2, 16 December 2026. Preserve upstream licenses and notices.',
  'source.tar is the unmodified upstream Git archive at f638f8e4db66cb69dec35ca061ad89034dd62445.',
  'hyper-source.tar.gz is the Hyper Compress source at 148f20f3f4cd11035fdd53dd1c20fb5a5d21cf3b.',
  'The modified files and patches record the exact local dependency and bilingual wording changes.',
  'On an isolated worker, install the pinned testing dependencies in portal with npm ci --ignore-scripts.',
  'Follow the Alpine trial procedure in deployment/toolbox/signature-review/README.md.',
  'Use the absolute path to source.tar instead of a Git clone. Acquire dependencies before offline replay.',
  'The November recipe describes its historical inputs only. It does not approve any new release.',
  '',
].join('\n'));
fs.mkdirSync(target);
execFileSync('tar', ['--sort=name', '--mtime=@1797379200', '--owner=0', '--group=0', '--numeric-owner',
  '--use-compress-program=gzip -n -1', '-cf', path.join(target, archive), '-C', temp, title], { timeout: 100000 });
install(file('trial-site/LICENSE'), path.join(target, 'bentopdf-LICENSE.txt'));
fs.writeFileSync(path.join(target, 'index.html'), proposed, { flag: 'wx' });
console.log(JSON.stringify({ stagedOnly: true, filename: archive,
  archiveSha256: hash(path.join(target, archive)), indexSha256: hash(path.join(target, 'index.html')) }));
