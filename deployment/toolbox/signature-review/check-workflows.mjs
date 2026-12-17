// Adapt only the transport and artifact identity of the pinned browser checks.
// A static-tree result is never a stopped-image or production receipt.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const pins = {
  'check-pdf-tools.mjs': '018dcc78f82edfe86391d88ee1db6fdeca724c24acf50c3650d31f6105d1aeb9',
  'pdf-parser-input.mjs': '48e2aefc048b14ec54dfa36006811c5bac469e824fd409535991cf7f4722c7bc',
  'pdf-parser-input.json': '973c7bf565dd37f698acf999c90fa6ed063968b20a0cc748089b160e2dba3a53',
  'pdf-en-a.pdf': '24e24e4483015ee330a37b1f4c33d2b92c63c0e4b6a6121366cc5943d9a442e0',
  'pdf-en-b.pdf': '8f1583b32b9bd2a0f776ee8f9894f87ba35c11022dd38684a8cdd45a3dcd2590',
  'scan-en.pdf': '53c40b0fce88838365797e987e796b6616173a2efd21fefa49a3fb505814dc6f',
  'scan-es.pdf': '73866961cf5fc7cd4376da95605f0243e7a79e9d71b04ab425b5637a309ab4ed',
};

function treeHash(root) {
  const sha = createHash('sha256');
  const files = fs.readdirSync(root, { recursive:true }).sort();
  for (const relative of files) {
    const file = path.join(root, relative);
    const stat = fs.lstatSync(file);
    if (stat.isDirectory()) continue;
    assert.ok(stat.isFile() && !relative.includes('\n'));
    const digest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    sha.update(digest + '  ' + relative + '\n');
  }
  return sha.digest('hex');
}

export async function workflows(root, port, attached = false) {
  assert.deepEqual(Object.keys(networkInterfaces()), ['lo']);
  assert.ok(Number.isInteger(port) && port > 1024 && port < 65536);
  assert.equal(path.basename(root), 'trial-site');
  const id = 'tree-sha256:' + treeHash(root);
  const temp = fs.mkdtempSync(path.join(process.env.TMPDIR, 'workflows-'));
  const scripts = path.join(temp, 'deployment/toolbox');
  const fixtures = path.join(temp, 'portal/public/examples');
  fs.mkdirSync(scripts, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  fs.symlinkSync('/sandbox/node_modules', path.join(temp, 'portal/node_modules'));
  for (const [file, pin] of Object.entries(pins)) {
    const bytes = fs.readFileSync(path.join('/inputs', file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), pin, file);
    fs.writeFileSync(path.join(file.endsWith('.pdf') ? fixtures : scripts, file), bytes, { flag: 'wx' });
  }
  const script = path.join(scripts, 'check-pdf-tools.mjs');
  let text = fs.readFileSync(script, 'utf8');
  function adapt(old, replacement) {
    assert.equal(text.split(old).length, 2, 'Workflow adapter input changed');
    text = text.replace(old, replacement);
  }
  adapt("const testArtifact=staged?execFileSync('docker',['inspect','--format','{{.Image}}','utilibre-bento-candidate-20261111'],{encoding:'utf8',timeout:10000}).trim():undefined;",
    "assert(staged && !diagnostic); const testArtifact='" + id + "';");
  adapt("import {execFileSync} from 'node:child_process';", '');
  adapt('chromium.launch({ headless: true,', "chromium.launch({ executablePath:'/chrome/chrome-headless-shell', headless: true,");
  adapt('--host-resolver-rules=MAP pdf.utilibre.org 127.0.0.1', '--host-resolver-rules=MAP pdf.utilibre.org 127.0.0.1:' + port);
  const mode = attached ? 'isolated-nginx-tree-local-dns' : 'isolated-static-tree-local-dns';
  adapt('isolated-candidate-local-dns', mode);
  fs.writeFileSync(script, text);
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [script, '--local-candidate'], {
      env: { ...process.env, BENTO_TEST_SOURCE: path.resolve('source') }, timeout: 315000, maxBuffer: 1024 * 1024,
    });
    const report = JSON.parse(stdout);
    assert.equal(report.testArtifact, id);
    assert.equal(report.mode, mode);
    assert.equal(report.result, 'passed');
    assert.deepEqual(report.externalAssetOrigins, []);
    assert.deepEqual(report.unexpectedWrites, []);
    assert.equal(report.checks.length, 5);
    return report;
  } catch (error) {
    if (error.stdout) console.error(error.stdout.slice(-6000));
    throw error;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
