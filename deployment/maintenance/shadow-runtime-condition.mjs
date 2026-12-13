import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const packageNames = new Set(['passwd','login.defs','login','libsubid4']);
const advisoryIds = new Set(['CVE-2007-5686','TEMP-0628843-DBAD28','CVE-2024-56433','CVE-2026-135901']);
const sha256 = /^[a-f0-9]{64}$/;
const probe = fileURLToPath(new URL('./shadow-runtime-probe.py', import.meta.url));

export function verifyShadowReview(expected, queueRows) {
  assert(sha256.test(expected));
  const file = `/var/lib/utilibre-maintenance/shadow-runtime-conditions/${expected}.json`;
  const info = statSync(file);
  assert(info.isFile() && info.uid === 0 && (info.mode & 0o022) === 0 && info.size <= 1024 * 1024);
  const bytes = readFileSync(file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
  const manifest = JSON.parse(bytes);
  assert.equal(manifest.schemaVersion, 1);
  assert(manifest.bindings.length > 0 && manifest.bindings.length <= 512);
  const keys = new Set();
  for (const row of manifest.bindings) {
    assert(!keys.has(row.key) && sha256.test(row.key) && sha256.test(row.runtimeSha256));
    keys.add(row.key);
    assert(advisoryIds.has(row.id) && packageNames.has(row.package) && ['debian','ubuntu'].includes(row.type));
    assert(typeof row.installed === 'string' && row.installed.length <= 100);
    assert.equal(createHash('sha256').update([row.artifact,row.id,row.package,row.installed].join('\n')).digest('hex'), row.key);
    assert(Array.isArray(row.roles) && row.roles.length > 0 && row.roles.length === new Set(row.roles).size);
    assert(row.roles.every(role => typeof role === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(role)));
    if (row.scope === 'host-os') {
      assert.deepEqual(row.roles, ['host']);
      assert.equal(row.artifact, 'host-dpkg');
    } else {
      assert.equal(row.scope, 'runtime-image');
      assert(/^sha256:[a-f0-9]{64}$/.test(row.artifact) && !row.roles.includes('host'));
    }
  }
  assert(new Set(manifest.bindings.flatMap(row => row.roles)).size <= 64);
  const available = queueRows.filter(row => keys.has(row.key));
  if (available.length === 0) return [];
  const input = JSON.stringify({manifest, queueRows:available});
  const valid = JSON.parse(execFileSync('python3',['-I',probe],{
    input, encoding:'utf8', timeout:70000, maxBuffer:131072, stdio:['pipe','pipe','pipe'],
  }));
  assert(Array.isArray(valid) && valid.every(key => keys.has(key)));
  return valid;
}
