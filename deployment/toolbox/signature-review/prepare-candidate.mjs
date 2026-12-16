// Reviewed, isolated rehearsal only. Never invoke release, publication or deployment scripts.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import path from 'node:path';

const revision = 'f638f8e4db66cb69dec35ca061ad89034dd62445';
const work = process.cwd();
assert.ok(work.startsWith('/var/tmp/codex/') && process.getuid() !== 0);
const phase = process.argv[2];
const trial = phase.startsWith('trial-');
const warming = phase === 'warm-cache' || phase === 'trial-warm-cache';
const inputs = warming ? path.join(work, 'in') : '/inputs';
const source = path.join(work, warming ? (trial ? 'trial-deps' : 'deps') : 'source');
const trialLock = 'af2cd0cd7120feaac6abedcef8e9e7a33917668cb867eb8457f8b6eb299b13c2';
if (!warming) {
  assert.deepEqual(Object.keys(networkInterfaces()), ['lo']);
  assert.equal(process.env.npm_config_offline, 'true');
}
const run = (command, args, cwd = work, timeout = 120000) =>
  execFileSync(command, args, { cwd, timeout, stdio: ['ignore', 'inherit', 'inherit'] });
const hash = (file, algorithm = 'sha256', encoding = 'hex') =>
  createHash(algorithm).update(fs.readFileSync(file)).digest(encoding);
const pins = {
  'source.tar': '23f879dd35051a84809287642d93bb19f3b0a595c8a39aab98570d3dba7a20c4',
  'bentopdf-release.json': 'e3bc07f055f16b97ab4565491d99d5e92fcfdc0579c108c001235d6d8e417a70',
  'prepare-bentopdf-seo.mjs': 'b014e0dee527ab1df9b2c70f0b3b3d84ec7abbc3e6b69bc4bbc3c73e76e4de77',
};
if (trial) Object.assign(pins, {
  'forge-1.4.5.patch': '77bc45c51d40c25dfb6fa63b1a66f6a2ffce9e6e02ae1c27b214b33cc1353c56',
  'trust-copy.patch': '11e7425b0de25fcc323d2ea97945e3120810526874d84b6e8cb3bb5f84ba9a71',
});
for (const [file, pin] of Object.entries(pins)) assert.equal(hash(path.join(inputs, file)), pin, file);
const release = JSON.parse(fs.readFileSync(path.join(inputs, 'bentopdf-release.json')));
assert.equal(release.sourceRevision, revision);
for (const name of ['build-bentopdf.mjs', 'prepare-bentopdf-airgap.mjs', 'bentopdf-runtime-lock.json', 'bentopdf-dependencies.patch']) {
  const match = Object.entries(release.integrationHashes).filter(([filename]) => path.basename(filename) === name);
  assert.equal(match.length, 1);
  assert.equal(hash(path.join(inputs, name)), match[0][1], name);
}
const lock = JSON.parse(fs.readFileSync(path.join(inputs, 'bentopdf-runtime-lock.json')));
for (const { sha256 } of lock) assert.equal(hash(path.join(warming ? work + '/assets' : '/assets', sha256)), sha256);

function replaceOnce(text, before, after) {
  assert.equal(text.split(before).length, 2, 'The pinned integration script has changed');
  return text.replace(before, after);
}

function install(tree = source) {
  const source = tree;
  const archive = path.join(inputs, 'source.tar');
  const fd = fs.openSync(archive, 'r');
  const commit = execFileSync('git', ['get-tar-commit-id'], { stdio: [fd, 'pipe', 'inherit'], encoding: 'utf8' });
  fs.closeSync(fd);
  assert.equal(commit.trim(), revision);
  if (!warming) fs.mkdirSync(source);
  const files = warming ? ['package.json', 'package-lock.json', 'vendor'] : [];
  run('tar', ['--no-same-owner', '-xf', archive, '-C', source, ...files]);
  for (const flags of [['--check'], []]) run('git', ['apply', ...flags, path.join(inputs, 'bentopdf-dependencies.patch')], source);
  const pkg = path.join(source, 'package.json');
  const npmLock = path.join(source, 'package-lock.json');
  assert.equal(hash(pkg), 'f46527f464996326ecbce8f3c0b056797a1faaf724209ac590b5c1971a4e7679');
  assert.equal(hash(npmLock), release.lockSha256);
  if (trial) {
    for (const patch of warming ? ['forge-1.4.5.patch'] : ['forge-1.4.5.patch', 'trust-copy.patch']) {
      for (const flags of [['--check'], []]) run('git', ['apply', ...flags, path.join(inputs, patch)], source);
    }
    assert.equal(hash(pkg), 'b3b957335b4450ea5958124cb629dd35dadb0b7fafdcd6d040099081744df2b5');
    assert.equal(hash(npmLock), trialLock);
    if (!warming) {
      assert.equal(hash(source + '/public/locales/en/tools.json'), 'ed5cdcc081dd0c4e8b40b2d47b1db883fdfc554f78cecdb9756f2c1908445876');
      assert.equal(hash(source + '/public/locales/es/tools.json'), '502f4e11bf2aa0d768197c10acb0b0cdc1a49beb5b7ab6e22505cc9df947158d');
      assert.equal(hash(source + '/src/pages/validate-signature-pdf.html'), '36fe6bfe8cbd92588eda7176376a01f92b483e01d1956ae872fe7ed81d267d5c');
    }
  }
  if (!warming) {
    // Restore only the detached commit marker from the authenticated Git archive.
    fs.mkdirSync(source + '/.git');
    fs.writeFileSync(source + '/.git/HEAD', commit);
    assert.equal(hash(source + '/src/js/logic/validate-signature-pdf.ts'), '1ebea7e18c64237ccaf132bd3b53da312ae74aea8b88c4b6d0ace840705e3b14');
    if (trial) return; // Real installation runs with the isolated Alpine builder below.
  }
  dependencies(source, npmLock, pkg);
}

function dependencies(source, npmLock, pkg) {
  const manifest = JSON.parse(fs.readFileSync(npmLock));
  const xlsx = manifest.packages['node_modules/xlsx'];
  assert.equal(xlsx.resolved, 'https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz');
  const mirror = path.join(inputs, 'xlsx.tgz');
  assert.equal('sha512-' + hash(mirror, 'sha512', 'base64'), xlsx.integrity);
  for (const { resolved } of Object.values(manifest.packages)) {
    if (!resolved || resolved === xlsx.resolved || resolved.startsWith('file:vendor/')) continue;
    assert.equal(new URL(resolved).origin, 'https://registry.npmjs.org');
  }
  // npm 12 rejects remote tarball dependencies. Use the same SRI-checked bytes as a
  // local file during installation only. Restore both original input files before building.
  const local = path.join(source, 'vendor/xlsx.tgz');
  fs.copyFileSync(mirror, local, fs.constants.COPYFILE_EXCL);
  const saved = new Map([[pkg, 1], [npmLock, 2]].map(([name, count]) => {
    const text = fs.readFileSync(name, 'utf8');
    assert.equal(text.split(xlsx.resolved).length, count + 1);
    fs.writeFileSync(name, text.replaceAll(xlsx.resolved, 'file:vendor/xlsx.tgz'));
    return [name, text];
  }));
  try {
    const fetch = warming && process.env.BENTO_FETCH === '1' ?
      ['--prefer-offline', '--fetch-retries=1', '--fetch-timeout=20000', '--maxsockets=6'] : ['--offline'];
    run('npm', ['ci', ...fetch, ...(warming && trial ? ['--libc=musl'] : []), '--ignore-scripts', '--no-fund', '--no-audit', '--no-progress'], source, 180000);
  } finally {
    for (const [name, text] of saved) fs.writeFileSync(name, text);
    fs.unlinkSync(local);
  }
  assert.equal(hash(npmLock), trial ? trialLock : release.lockSha256);
  assert.equal(JSON.parse(fs.readFileSync(source + '/node_modules/node-forge/package.json')).version, trial ? '1.4.5' : '1.4.1');
}

function alpineInstall() {
  assert.equal(process.version, 'v24.21.0');
  for (const dir of ['source', 'docs-source']) {
    const folder = path.join(work, dir);
    const npmLock = path.join(folder, 'package-lock.json');
    assert.equal(hash(npmLock), trialLock);
    dependencies(folder, npmLock, path.join(folder, 'package.json'));
  }
}

function build() {
  run('node', ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=1',
    'src/tests/validate-signature-extraction.test.ts', 'src/tests/validate-signature-trust.test.ts'], source);
  // Include the native page in a disposable build without editing the production recipe.
  if (trial) assert.equal(hash(source + '/package-lock.json'), trialLock);
  const buildScript = replaceOnce(fs.readFileSync('/inputs/build-bentopdf.mjs', 'utf8'),
    "DISABLE_TOOLS:'validate-signature-pdf'", "DISABLE_TOOLS:''");
  fs.writeFileSync('build-offline.mjs', buildScript, { flag: 'wx' });
  run('node', ['build-offline.mjs', source], work, 615000);
}

function airgap() {
  const template = fs.readFileSync('/inputs/prepare-bentopdf-airgap.mjs', 'utf8');
  assert.ok(template.includes("disabledTools:['validate-signature-pdf']"));
  const localTemp = replaceOnce(template, "'/opt/utilibre/bentopdf-assets-'", "process.env.TMPDIR+'/assets-'");
  const script = replaceOnce(localTemp,
    "const response=await fetch(url,{signal:AbortSignal.timeout(60000)});assert(response.ok,`Asset HTTP ${response.status}`);\n const data=Buffer.from(await response.arrayBuffer());",
    "const data=await readFile('/assets/'+locked.find(x=>x.url===url).sha256);");
  for (const name of ['prepare-bentopdf-seo.mjs', 'bentopdf-runtime-lock.json'])
    fs.copyFileSync(path.join(inputs, name), name, fs.constants.COPYFILE_EXCL);
  const destination = path.join(work, trial ? 'trial-site' : 'site');
  // Never run the trial recipe on the November release. Only the disposable
  // 1.4.5 candidate gets an enabled policy and the reviewed bilingual copy.
  let adapter = script;
  if (trial) {
    assert.equal(hash(path.join(source, 'package-lock.json')), trialLock);
    assert.equal(JSON.parse(fs.readFileSync(source + '/node_modules/node-forge/package.json')).version, '1.4.5');
    adapter = replaceOnce(script, "disabledTools:['validate-signature-pdf']", 'disabledTools:[]');
  }
  fs.writeFileSync('airgap-offline.mjs', adapter, { flag: 'wx' });
  run('node', ['airgap-offline.mjs', source, destination], work, 240000);
  const read = name => JSON.parse(fs.readFileSync(path.join(destination, name)));
  assert.deepEqual(read('config.json'), { disabledTools: trial ? [] : ['validate-signature-pdf'] });
  assert.deepEqual(read('asset-manifest.json'), lock);
  console.log(JSON.stringify({ revision, packageLock: trial ? trialLock : release.lockSha256, assets: lock.length, activated: false }));
}

assert.equal(process.argv.length, 3);
switch (process.argv[2]) {
  case 'trial-stage': install(); install(path.join(work, 'docs-source')); break;
  case 'trial-install': alpineInstall(); break;
  case 'trial-build': assert.equal(process.version, 'v24.21.0'); build(); break;
  case 'trial-docs':
    assert.equal(process.version, 'v24.21.0');
    process.env.NODE_OPTIONS = '--max-old-space-size=4096';
    run('npm', ['run', 'docs:build'], path.join(work, 'docs-source'), 600000);
    break;
  case 'trial-warm-cache':
  case 'warm-cache':
  case 'install': install(); break;
  case 'build': build(); break;
  case 'trial-airgap':
  case 'airgap': airgap(); break;
  default: throw new Error('Expected install, build or airgap');
}
