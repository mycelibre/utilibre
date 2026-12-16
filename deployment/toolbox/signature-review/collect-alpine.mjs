// Download only the pinned linux/amd64 compiler layers. No registry login or daemon.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [mode, prior] = process.argv.slice(2);
assert.ok(mode === '--trial-fetch' || mode === '--trial-cached');
assert.match(process.cwd(), /^\/var\/tmp\/codex\/bento-[\w-]+(?:\/candidate)?$/);
const index = 'ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1';
const platform = '83f1c388c31fb2e51f7cbd4dea949b96260798c98f206e8e4696bc93bd964e3a';
fs.mkdirSync('builder');
function obtain(name, digest, size, kind) {
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(size) && size > 0 && size <= 64000000);
  const target = path.join('builder', name);
  if (mode === '--trial-cached') {
    fs.copyFileSync(path.join(prior, target), target, fs.constants.COPYFILE_EXCL);
  } else {
    const resource = kind ? 'manifests' : 'blobs';
    execFileSync('curl', ['-q', '-fsSL', '--proto', '=https', '--proto-redir', '=https',
      '--max-redirs', '2', '--max-time', '55', '--max-filesize', String(size),
      ...(kind ? ['-H', 'Accept: application/vnd.oci.image.' + kind + '.v1+json'] : []),
      '-o', target, 'https://mirror.gcr.io/v2/library/node/' + resource + '/sha256:' + digest],
    { timeout: 60000, env: { PATH: '/usr/bin:/bin' } });
  }
  const bytes = fs.readFileSync(target);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
  return kind ? JSON.parse(bytes) : target;
}
const list = obtain('index.json', index, 327680, 'index');
const node = list.manifests.find(row => row.platform.os === 'linux' && row.platform.architecture === 'amd64');
assert.equal(node.digest, 'sha256:' + platform);
const manifest = obtain('amd64.json', platform, node.size, 'manifest');
assert.equal(manifest.layers.length, 4);
fs.mkdirSync('alpine');
fs.chownSync('alpine', 65534, 65534);
for (const [i, layer] of manifest.layers.entries()) {
  assert.equal(layer.mediaType, 'application/vnd.oci.image.layer.v1.tar+gzip');
  const archive = obtain('layer-' + i + '.tar.gz', layer.digest.slice(7), layer.size);
  execFileSync('tar', ['--no-same-owner', '--no-same-permissions', '-xzf', archive, '-C', 'alpine'],
    { timeout: 60000, uid: 65534, gid: 65534, env: { PATH: '/usr/bin:/bin' } });
}
execFileSync('chown', ['-hR', 'root:root', 'alpine'], { timeout: 30000 });
for (const directory of ['inputs', 'assets', 'sandbox', 'var/tmp/codex/bento-work',
  'var/tmp/codex/bento-tmp', 'var/tmp/codex/bento-cache']) {
  fs.mkdirSync(path.join('alpine', directory), { recursive: true });
}
