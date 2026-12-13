import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const readers = ['rimgo', 'gothub', 'anonymousoverflow'];
const [app, destination] = process.argv.slice(2);
assert(readers.includes(app) && destination && process.argv.length === 4,
  'Usage: node rebuild-readers.mjs rimgo|gothub|anonymousoverflow NEW_OUTPUT_DIRECTORY');

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const november = path.join(repo, 'deployment/maintenance/security-20261109');
const retained = path.join('/var/lib/utilibre-maintenance/security-20261109/xnet', app);
const source = path.join(retained, 'source');
const locks = path.join(november, 'xnet-locks', app);
const output = path.resolve(destination);
const modules = path.join(output, 'modules');
const artifacts = path.join(output, 'artifacts');
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const manifest = json(path.join(november, 'xnet-inputs.json'));
const spec = manifest.rows.find(row => row.key === app);
const recipe = path.join(repo, manifest.existingBuildRecipe);
const sourceProof = path.join(retained, 'source-proof.json');
const proof = json(sourceProof);
const compiled = json(path.join(retained, 'compiled.json'));

function verifyInputs() {
  assert.equal(sha(recipe), manifest.buildRecipeSha256);
  assert.equal(sha(sourceProof), spec.sourceProofSha256);
  assert.equal(proof.sourceRevision, spec.sourceRevision);
  for (const file of proof.sourceFiles) {
    assert.equal(sha(path.join(source, file.path)), file.sha256, file.path);
  }
  for (const [file, digest] of Object.entries(spec.locks)) {
    assert.equal(sha(path.join(locks, file)), digest, file);
  }
  assert.equal(sha(path.join(retained, app + '-original')), spec.oldBinarySha256);
  if (app === 'rimgo') {
    assert.equal(sha(path.join(retained, 'rimgo-app.css')),
      sha('/var/lib/utilibre-maintenance/security-20261028/codec/rimgo/rimgo-app.css'));
  }
}

verifyInputs();
fs.mkdirSync(output, {mode: 0o700});
fs.mkdirSync(modules);
fs.mkdirSync(artifacts);

for (const phase of ['download', 'build']) {
  const moduleMount = `${modules}:/work/mod${phase === 'build' ? ':ro' : ''}`;
  execFileSync('docker', [
    'run', '--rm', '--network', phase === 'build' ? 'none' : 'bridge',
    '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
    '--cpus', '1', '--memory', '2g', '--pids-limit', '128',
    '--tmpfs', '/work:rw,exec,size=2g,mode=1777', '--tmpfs', '/tmp:rw,size=32m',
    '-e', `EXPECTED_GO=${manifest.compilerVersion}`, '-e', `UTILIBRE_PHASE=${phase}`,
    '-e', 'GOPROXY=https://proxy.golang.org', '-e', 'GOSUMDB=sum.golang.org',
    '-v', `${recipe}:/reader-build.sh:ro`, '-v', `${source}:/source/${app}:ro`,
    '-v', `${locks}:/recipe/locks/${app}:ro`, '-v', `${retained}:/input:ro`,
    '-v', `${artifacts}:/output`, '-v', moduleMount, manifest.compiler, 'sh', '/reader-build.sh', app,
  ], {stdio: 'inherit'});
}

verifyInputs();
const binary = path.join(artifacts, app);
assert(compiled.passed && compiled.binarySha256);
assert.equal(sha(binary), compiled.binarySha256,
  'Rebuild differs from the verified application release artifact');
fs.writeFileSync(path.join(output, 'rebuild.json'), JSON.stringify({
  application: app,
  sourceRevision: spec.sourceRevision,
  locks: spec.locks,
  compilerImage: manifest.compiler,
  binary,
  binarySha256: compiled.binarySha256,
  tests: path.join(artifacts, app + '-tests.txt'),
  mode: 'isolated rebuild',
}, null, 2) + '\n', {flag: 'wx', mode: 0o600});
