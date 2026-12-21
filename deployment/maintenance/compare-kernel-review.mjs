// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Read-only evidence. The comparison never creates or extends a decision.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { collectRunningKernel } from './running-kernel.mjs';

const root = '/var/lib/utilibre-maintenance/';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => readFileSync(path, 'utf8');
function pinned(path, digest) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.uid === 0 && !(stat.mode & 0o022) && stat.size < 32000000);
  const bytes = readFileSync(path);
  assert.equal(sha(bytes), digest, 'Unexpected evidence file ' + path);
  return bytes.toString('utf8');
}

// These are observations only. An absent option need not exist in this
// kernel's generated configuration. Never turn absence into a disposition.
export function compareCondition(record, prior, facts) {
  assert.equal(record.status, 'no-recorded-fix');
  assert.equal(record.service, 'Debian kernel');
  assert.equal(prior.id, record.advisory);
  assert.equal(prior.package, record.package);
  assert.equal(prior.installed, record.reportedVersion);
  assert.equal(prior.scope, 'host-running-kernel');
  assert.equal(prior.status, prior.decision.status);
  const reason = prior.decision.reason;
  const evidence = { advisory: record.advisory, queueKey: record.queueKey, priorKey: prior.key };
  const pending = { ...evidence, evidence: 'requires-review' };
  if (prior.status === 'not-affected' && facts.sameBuildOptions && facts.amd64) {
    if (/^The affected source is confined to (arm64|arm|s390|loongarch|um|powerpc|riscv|parisc)\./.test(reason)) {
      return { ...evidence, evidence: 'architecture-unchanged' };
    }
    const match = reason.match(/^The authenticated cloud build excludes [^.]+ with (CONFIG_\w+(?:, CONFIG_\w+)*) disabled\./)
      || reason.match(/^The affected [^.]+ is excluded from the x86_64 build and (CONFIG_\w+) is disabled\./);
    if (match) {
      const options = match[1].split(', ');
      if (options.every(name => !facts.enabled.has(name))) {
        return { ...evidence, evidence: 'build-options-unchanged', options };
      }
    }
  }
  if (prior.status !== 'mitigated') return pending;
  if (prior.id === 'CVE-2021-3864' && facts.coreOutputDisabled) {
    return { ...evidence, evidence: 'core-output-policy-present' };
  }
  const module = prior.id === 'CVE-2026-143060' ? 'ksmbd' :
    reason.match(/^The affected (ksmbd|netfs|nfsd|xfs|cifs) module code is packaged and unloaded\./)?.[1];
  if (!module || !facts.blocked.has(module)) return pending;
  if (module === 'ksmbd' && !facts.smbPortsUnused) return pending;
  return { ...evidence, evidence: 'module-policy-present', module };
}

const modules = ['netfs', 'nfsd', 'xfs', 'ksmbd', 'cifs'];
function hostControls() {
  const policy = pinned('/etc/modprobe.d/00-utilibre-unused-filesystems.conf',
    '39e338c84708d35dfb6b5103709ab31d48112ee001ee09b2045cbed79e318d65');
  pinned('/etc/modprobe.d/utilibre-disable-unused-ksmbd.conf',
    '1f02a52efc5b72ebf8803a818266b3c4499609d6df56302440966962ff0561a9');
  const loaded = new Set(read('/proc/modules').split('\n').map(line => line.split(' ')[0]));
  const blocked = new Set();
  const run = (binary, args) => execFileSync(binary, args, {
    cwd: '/', encoding: 'utf8', env: { PATH: '/usr/sbin:/usr/bin', LC_ALL: 'C' },
    timeout: 5000, maxBuffer: 65536,
  });
  // Only immutable adapter arguments. Dry-run never inserts a module.
  for (const name of modules) {
    if (loaded.has(name)) continue;
    const plan = run('/usr/sbin/modprobe', ['--dry-run', '--verbose', name]);
    if (!plan.split('\n').some(line => line.trim() === 'install /bin/false')) continue;
    if (name === 'cifs') {
      if (blocked.has('netfs') && run('/usr/sbin/modinfo', ['-F', 'depends', 'cifs']).trim().split(',').includes('netfs')) {
        blocked.add(name);
      }
    } else if (policy.includes('install ' + name + ' /bin/false\n') && !plan.includes('/' + name + '.ko')) {
      blocked.add(name);
    }
  }
  const smbPortsUnused = ['/proc/net/tcp', '/proc/net/tcp6'].every(path =>
    !read(path).split('\n').some(line => /^\s*\d+:\s+[A-F0-9]+:(008B|01BD)\s+\S+\s+0A\b/i.test(line)));
  const coreOutputDisabled = read('/proc/sys/kernel/core_pattern').trim() === '|/bin/false'
    && read('/proc/sys/fs/suid_dumpable').trim() === '0';
  return { blocked, smbPortsUnused, coreOutputDisabled };
}

// The conditional review is limited to one kernel advisory and one boot.
// Loading by a privileged operator remains possible. Missing evidence, a
// changed boot or a changed control must reopen the review during queue rebuild.
export function ksmbdReviewKeys(digest, items, kernel, facts) {
  if (digest !== kernel.sha256 || !facts.blocked.has('ksmbd') || facts.smbPortsUnused !== true) return [];
  const rows = items.filter(item => item.scope === 'host-running-kernel'
    && item.id === 'CVE-2026-143060' && item.status !== 'not-rechecked'
    && item.artifact === 'host-running-kernel@sha256:' + digest
    && item.package === kernel.binding.package && item.installed === kernel.binding.sourceVersion);
  return rows.length === 1 ? [rows[0].key] : [];
}

export async function verifyKsmbdReview(digest, items) {
  const kernel = await collectRunningKernel();
  const current = pinned('/boot/config-' + kernel.binding.release, kernel.binding.configSha256);
  assert.match(current, /^CONFIG_SMB_SERVER=m$/m);
  const facts = hostControls();
  assert.equal((await collectRunningKernel()).sha256, kernel.sha256);
  return ksmbdReviewKeys(digest, items, kernel, facts);
}

async function compare() {
  const baseline = JSON.parse(pinned(root + 'security-queue.pre-rescan-20261213e.json',
    '1f5027f17e0de3e87e8927f473e599e556b8ea5ed2d5a9f1c2d4e4f640ce2cb9'));
  const saved = JSON.parse(pinned(root + 'space-review-20261217/overdue.json',
    '5c2831f0a727b82c7cfa2cff51f8b310ea84ee7f0c1d88b07a9a659db48c9b60'));
  pinned(root + 'security-queue.json', saved.sourceSHA256);
  const before = await collectRunningKernel();
  const { binding } = before;
  assert.equal(binding.release, '6.12.122+deb13-cloud-amd64');
  assert.equal(binding.sourceVersion, '6.12.122-1');
  assert.equal(binding.imageSha256, 'bedb91c1e9d46402fd5fff6831533429c4861b66918eb201eb2bd9c63bba47b4');
  const original = pinned('/boot/config-6.12.121+deb13-cloud-amd64',
    'dfd1abc46f28063bc869178bf2ed5bfec5830b0b0621f9ccec3f10ba5e7a7359');
  const current = pinned('/boot/config-' + binding.release, binding.configSha256);
  const sameBuildOptions = original.replace('# Linux/x86 6.12.121 Kernel Configuration',
    '# Linux/x86 6.12.122 Kernel Configuration') === current;
  assert.ok(sameBuildOptions, 'Re-evaluate changed kernel configuration');
  const facts = { ...hostControls(), sameBuildOptions,
    amd64: binding.architecture === 'amd64' && current.includes('\nCONFIG_X86_64=y\n'),
    enabled: new Set([...current.matchAll(/^(CONFIG_\w+)=/gm)].map(m => m[1])) };
  const rows = saved.records.filter(r => r.status === 'no-recorded-fix');
  assert.equal(rows.length, 254);
  assert.equal(new Set(rows.map(r => r.advisory)).size, 254);
  const results = rows.map(row => {
    const matches = baseline.items.filter(i => i.scope === 'host-running-kernel' && i.id === row.advisory);
    assert.equal(matches.length, 1);
    return compareCondition(row, matches[0], facts);
  });
  assert.equal((await collectRunningKernel()).sha256, before.sha256, 'Boot changed');
  assert.deepEqual(hostControls(), {blocked: facts.blocked, smbPortsUnused: facts.smbPortsUnused,
    coreOutputDisabled: facts.coreOutputDisabled}, 'Host policy changed');
  return { kernel: binding.release, source: binding.sourceVersion, bootBinding: before.sha256,
    sameBuildOptions, smbPortsUnused: facts.smbPortsUnused, blocked: [...facts.blocked],
    evidenceOnly: true, sourceQueue: saved.sourceSHA256, results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 2);
  console.log(JSON.stringify(await compare(), null, 2));
}
