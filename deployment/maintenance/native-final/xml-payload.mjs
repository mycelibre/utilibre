// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Read-only evidence for reviewed native packages after downstream rebuilds.
// This does not update the queue, approve releases or inspect mounted user data.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {freshScan, specs, validateObserved} from '../review-native-backports.mjs';

const directory = '/usr/lib/x86_64-linux-gnu/';
const xmlRoles = specs.filter(s => s.id === 'CVE-2026-6653' && s.kind !== 'host' &&
  (s.version.endsWith('deb13u3+utilibre1') || s.bookFollowup === true));
const expatRoles = new Set([
  'utilibre-expanded-breezewiki-1', 'utilibre-priviblur-priviblur-1', 'utilibre-services-rsshub-1',
  'utilibre-services-freshrss-1', 'utilibre-records-grist-1', 'utilibre-expanded-penpot-exporter-1',
  'utilibre-expanded-penpot-backend-1', 'utilibre-pack-forms-app-1', 'utilibre-kitchenowl-app-1'
]);
const expat = {
  kind: 'expat', version: '2.11.0-2+utilibre1', packages: ['libexpat1'],
  library: directory + 'libexpat.so.1.14.0',
  sha: 'de9dd8d6cd41851ab575d5bb1e83fd646d2a93d47e2b042415edfde10e4a754e',
  wide: directory + 'libexpatw.so.1.14.0',
  wideSha: 'feff89e08c20b7552332b0bebbd2e3105f00725da380043902e0dc66db67fc66'
};
// These are the reviewed patch sets. Other advisories require separate evidence.
const expatFixes = new Map([
  ...[113351, 115506, 117610, 118370].map(n => [n, 'Debian 2.10.0-1']),
  ...[124317, 128241, 134703].map(n => [n, 'Debian 2.11.0-1']),
  [137951, 'Debian 2.11.0-2'], [137992, 'libexpat PR 1537'], [139881, 'libexpat PR 1542'],
  [141595, 'libexpat PR 1535'], [141596, 'libexpat PR 1545']
]);
const xmlFixes = new Set([76781, 86137, 86138, 86140, 86141, 86142, 86143, 86144]);

function policy(item) {
  if (item.type !== 'debian' || item.scope !== 'runtime-image' || item.status !== 'needs-review' ||
      !/^sha256:[a-f0-9]{64}$/.test(item.artifact) || !Array.isArray(item.containers) ||
      item.containers.length !== 1 || !/^CVE-2026-[1-9]\d+$/.test(item.id)) return;
  const [name] = item.containers;
  const number = Number(item.id.slice(9));
  if (item.package === 'libexpat1' && item.installed === expat.version && expatRoles.has(name) && expatFixes.has(number)) {
    return {...expat, containers: [name], basis: expatFixes.get(number)};
  }
  // The original Bookworm build lacked these changes. Require the exact
  // follow-up version and the corresponding independently pinned ELF.
  const xml = xmlRoles.find(s => s.containers.includes(name) && s.version === item.installed);
  if (xml && item.package === 'libxml2' && xmlFixes.has(number)) {
    return {...xml, basis: 'native-final/libxml-dhi-patches.sha256'};
  }
}

export function checkXmlPayload(item, observe) {
  const rule = policy(item);
  if (!rule) return null;
  const [name] = item.containers;
  const paths = [rule.library, rule.privateLibrary, rule.wide].filter(Boolean);
  const {before, after, version, files} = observe(name, item.package, paths);
  assert.deepEqual(before, after, 'Runtime changed during observation');
  assert.match(before.id, /^[a-f0-9]{64}$/);
  assert.equal(before.image, item.artifact);
  assert.equal(before.name, name);
  validateObserved({...rule, id: item.id, artifact: before.image}, item, {
    version, librarySha256: files[rule.library], privateLibrarySha256: files[rule.privateLibrary]
  });
  if (rule.wide) assert.equal(files[rule.wide], rule.wideSha, 'Expat wide provider mismatch');
  const {id: containerId, ...runtime} = before;
  return {key: item.key, id: item.id, package: item.package, version, basis: rule.basis, containerId, ...runtime, files};
}

// Opt in to fresh measurements of existing mitigations. The ledger, status and
// expiry are never modified. Conditional reviews require their own guard.
export function recheckDue(item, observe, now = Date.now()) {
  const d = item.decision;
  const until = Date.parse(d?.expiresAt) - now;
  if (item.status !== 'mitigated' || !d || d.status !== item.status || d.condition ||
      !item.key || d.key !== item.key || !(until > 0 && until <= 86400000)) return null;
  const proof = checkXmlPayload({...item, status: 'needs-review'}, observe);
  return proof && {...proof, previousExpiry: d.expiresAt};
}

function observeRuntime(name, pkg, paths) {
  const docker = (...args) => execFileSync('docker', args, {encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe']}).trim();
  const inspect = () => {
    const [x] = JSON.parse(docker('inspect', name));
    assert(x.State.Running && x.State.Pid > 0 && (!x.State.Health || x.State.Health.Status === 'healthy'));
    for (const path of paths) {
      assert(!x.Mounts.some(m => m.Destination === '/' || path === m.Destination || path.startsWith(m.Destination + '/')));
    }
    return {name: x.Name.slice(1), image: x.Image, id: x.Id, pid: x.State.Pid, startedAt: x.State.StartedAt};
  };
  const before = inspect();
  const version = docker('exec', before.id, 'dpkg-query', '-W', '-f=${Version}', pkg);
  const files = {};
  for (const path of paths) {
    const file = '/proc/' + before.pid + '/root' + path;
    const stat = lstatSync(file);
    assert(stat.isFile() && stat.size < 16 * 1024 ** 2);
    files[path] = createHash('sha256').update(readFileSync(file)).digest('hex');
  }
  return {before, version, files, after: inspect()};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const due = process.argv[2] === '--recheck-due';
  assert.equal(process.argv.length, due ? 3 : 2);
  const read = file => JSON.parse(readFileSync('/var/lib/utilibre-maintenance/' + file));
  const queue = read('security-queue.json'), scan = read('security.json');
  freshScan(queue, scan);
  assert.equal(queue.status, 'current');
  assert.equal(scan.status, 'checked');
  const seen = new Map(), proofs = [], now = Date.now();
  for (const item of queue.items) {
    const measure = (name, pkg, paths) => {
      const target = scan.images.find(i => i.id === item.artifact);
      assert.equal(target?.status, 'checked');
      assert.deepEqual(target.containers, item.containers);
      assert(target.findings.some(f => ['id', 'package', 'installed', 'type', 'target'].every(k => f[k] === item[k])));
      const key = item.artifact + ':' + name + ':' + pkg;
      if (!seen.has(key)) seen.set(key, observeRuntime(name, pkg, paths));
      return seen.get(key);
    };
    const proof = due ? recheckDue(item, measure, now) : checkXmlPayload(item, measure);
    if (!proof) continue;
    proofs.push(proof);
  }
  assert.equal(read('security.json').completedAt, queue.scanDate);
  console.log(JSON.stringify({scanDate: queue.scanDate, proofs, applied: false}));
}
