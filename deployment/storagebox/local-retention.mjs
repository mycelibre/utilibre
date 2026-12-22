// The only production roots are defined by the native backup selector.
// Preview and apply both inspect an entire class before unlinking any of it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir, realpath, rmdir, unlink, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectSnapshot, parseManifest, sources } from './backup-native.mjs';

export const day = 86_400_000;
const pack = sources.find(s => s.id === 'pack');
export const classes = [
  ...sources.map(s => ({ ...s, days: s.id === 'core' ? 7 : 14 })),
  { ...sources[0], id: 'weekly', pattern: /^weekly-\d{8}-\d{6}$/, days: 28 },
  { ...pack, id: 'wallabag', root: '/opt/utilibre/wallabag-backups', days: 14 },
];
const ancillary = {
  identity: ['RESTORE-VERIFIED.txt'], expanded: ['RESTORE-VERIFIED.txt'],
  community: ['RESTORE-VERIFIED.txt', 'fmd.sqlite-shm', 'fmd.sqlite-wal', 'kuma.sqlite-shm', 'kuma.sqlite-wal'],
  spliit: ['RESTORE-VERIFIED.json'], newsletters: ['RESTORE-VERIFIED.json'],
  wishlist: ['RESTORE-VERIFIED.json', 'prod.db-shm', 'prod.db-wal'],
  kitchenowl: ['RESTORE-VERIFIED.json', 'database.db-shm', 'database.db-wal'],
  chhoto: ['metadata.json', 'private/operator.json', 'private/runtime.env'],
  core: ['backup.log'], weekly: ['backup.log'],
};

function ensure(condition, reason) {
  if (!condition) throw Error(reason);
}

function timestamp(name) {
  const match = /^(?:[a-z]+-)?(\d{4})-?(\d\d)-?(\d\d)[T-](\d\d)-?(\d\d)-?(\d\d)(?:-(\d{3}))?Z?$/.exec(name);
  if (!match) return NaN;
  const [,y,m,d,h,i,s,ms='000'] = match;
  const text = y+'-'+m+'-'+d+'T'+h+':'+i+':'+s+'.'+ms+'Z';
  const date = Date.parse(text);
  return Number.isFinite(date) && new Date(date).toISOString() === text ? date : NaN;
}

async function safeDir(path, device) {
  const st = await lstat(path);
  ensure(st.isDirectory() && st.uid === process.getuid() && !(st.mode & 0o022) &&
    (!device || st.dev === device) && await realpath(path) === resolve(path), 'unsafe-directory');
  return st;
}

async function inspectTree(spec, name, verify) {
  const dir = join(spec.root, name);
  const root = await safeDir(spec.root);
  const st = await safeDir(dir, root.dev);
  const stats = new Map(), subdirs = [];
  let bytes = 0, latest = Math.max(timestamp(name), st.mtimeMs);
  async function walk(relative) {
    for (const item of (await readdir(join(dir, relative))).sort()) {
      const file = join(relative, item), path = join(dir, file);
      const info = await lstat(path);
      latest = Math.max(latest, info.mtimeMs);
      if (info.isDirectory()) {
        ensure(file.split('/').length < 8, 'unexpected-depth');
        await safeDir(path, root.dev);
        await walk(file);
        subdirs.push(file);
      } else {
        ensure(info.isFile() && info.dev === root.dev && !(info.mode & 0o022) &&
          (info.nlink === 1 || ['weekly','core'].includes(spec.id)), 'unsafe-file');
        stats.set(file, [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs]);
        bytes += info.size;
      }
    }
  }
  await walk('');
  ensure(Number.isFinite(latest) && stats.has(spec.marker) && stats.get(spec.marker)[2] <= 1024 ** 2 &&
    (!spec.complete || stats.has('COMPLETE')), 'incomplete');
  const manifest = await readFile(join(dir, spec.marker), 'utf8');
  const entries = parseManifest(spec.marker, manifest);
  const allowed = new Set([spec.marker, ...(ancillary[spec.id] || []), ...entries.map(([file]) => file)]);
  if (spec.complete) allowed.add('COMPLETE');
  ensure([...stats.keys()].every(f => allowed.has(f)) &&
    subdirs.every(d => [...stats.keys()].some(f => f.startsWith(d+'/'))), 'unexpected-content');
  for (const [file, hash] of entries) {
    ensure(stats.has(file), 'missing-payload');
    if (verify) {
      const digest = createHash('sha256');
      for await (const chunk of createReadStream(join(dir, file))) digest.update(chunk);
      ensure(digest.digest('hex') === hash, 'checksum');
    }
  }
  const fingerprint = createHash('sha256').update(JSON.stringify([st.dev, st.ino, st.ctimeMs, manifest, ...stats])).digest('hex');
  return { name, fingerprint, bytes, latest, files: [...stats.keys()], subdirs };
}

export async function planLocal(spec, now = Date.now()) {
  await safeDir(spec.root);
  const names = (await readdir(spec.root)).filter(n => spec.pattern.test(n));
  const held = [], keep = [], remove = [];
  for (const name of names.sort()) {
    try {
      const tree = await inspectTree(spec, name, true);
      ensure(tree.latest <= now + 300000, 'clock');
      (tree.latest <= now - spec.days * day ? remove : keep).push(tree);
    } catch (e) { held.push({ name, reason: e.code || e.message }); }
  }
  // Old standalone Wallabag archives are replaced by the current pack. Weekly
  // hardlinks have separate slots. Never use an expired copy as a safety floor.
  if (spec.id === 'wallabag') {
    const backups = await planLocal({ ...pack, days: 14 }, now);
    ensure(backups.keep >= 2, 'missing-pack');
    const current = await inspectSnapshot(pack, now);
    ensure(current.files.includes(join(current.directory, 'wallabag.sqlite.cms')), 'missing-wallabag');
  } else {
    const interval = spec.id === 'weekly' ? 8 * day : 36 * 3600000;
    const valid = keep.filter(t => timestamp(t.name) > now - spec.days * day)
      .sort((a,b) => timestamp(b.name) - timestamp(a.name));
    ensure(valid.length >= 2 && timestamp(valid[0].name) >= now - interval, 'insufficient-fresh-copies');
    if (spec.id !== 'weekly') await inspectSnapshot(spec, now);
  }
  return { id: spec.id, keep: keep.length, held, remove };
}

export async function pruneLocal(spec, plan, now = Date.now()) {
  const next = await planLocal(spec, now);
  ensure(JSON.stringify(plan) === JSON.stringify(next), 'plan-changed');
  for (const item of next.remove) {
    const tree = await inspectTree(spec, item.name, true);
    ensure(tree.fingerprint === item.fingerprint && tree.latest <= now - spec.days * day, 'changed');
    const dir = join(spec.root, item.name);
    // Never use recursive rm. Leave a failed partial generation for review.
    for (const file of tree.files) await unlink(join(dir, file));
    for (const subdir of tree.subdirs) await rmdir(join(dir, subdir));
    await rmdir(dir);
  }
}

export function checkReceipts(offsite, recovery, now) {
  const age = x => now - Date.parse(x.date);
  ensure(offsite.status === 'uploaded-and-metadata-checked' && offsite.sourceCount === sources.length &&
    /^[a-f0-9]{64}$/.test(offsite.snapshot) && offsite.retention?.metadataChecked === true &&
    offsite.retention.kept >= 2 && age(offsite) >= 0 && age(offsite) < 36 * 3600000, 'offsite-guard');
  ensure(recovery.status === 'passed' && age(recovery) >= 0 && age(recovery) < 8 * day &&
    ['freshrss-native-restore','storagebox-encrypted-roundtrip'].every(id =>
      recovery.results?.some(item => item.id === id && item.status === 'passed')), 'recovery-guard');
}

async function rehearse() {
  const base = '/var/tmp/codex';
  await safeDir(base);
  const tmp = await mkdtemp(join(base, 'retention-' + new Date().toISOString().slice(0,10) + '-'));
  try {
    execFileSync(process.execPath, ['--test', fileURLToPath(new URL('./local-retention.test.mjs', import.meta.url))],
      { env: { PATH: '/opt/utilibre/maintenance/bin:/usr/bin:/bin', TMPDIR: tmp },
        stdio: 'inherit', timeout: 180000 });
  } finally { await rm(tmp, { recursive: true, force: true }); }
}

// Bind a supervised first run to the reviewed generations, not just totals.
// Keep the clock and private paths out of the public summary.
export function planDigest(plans) {
  return createHash('sha256').update(JSON.stringify(plans)).digest('hex');
}

async function main() {
  const [mode, expected] = process.argv.slice(2);
  const supervised = mode === '--apply' && process.argv.length === 4 && /^[0-9a-f]{64}$/.test(expected);
  const scheduled = mode === '--scheduled' && process.argv.length === 3 && !!process.env.INVOCATION_ID;
  const apply = supervised || scheduled;
  ensure(process.getuid() === 0 && (process.argv.length === 2 || apply), 'usage');
  const now = Date.now();
  const read = async path => JSON.parse(await readFile(path, 'utf8'));
  if (apply) checkReceipts(await read('/opt/utilibre/storagebox/private/last-success.json'),
    await read('/var/lib/utilibre-maintenance/recovery.json'), now);
  if (apply) await rehearse();
  const plans = [];
  for (const spec of classes) {
    try { plans.push(await planLocal(spec, now)); }
    catch (e) { plans.push({ id: spec.id, blocked: e.code || e.message }); }
  }
  const digest = planDigest(plans);
  if (supervised) ensure(digest === expected, 'reviewed-plan-changed');
  const result = [];
  const blocked = plans.some(p => p.blocked);
  for (const [index, plan] of plans.entries()) {
    if (plan.blocked) { result.push(plan); continue; }
    const { id, keep, held, remove } = plan;
    try {
      if (apply && !blocked && remove.length) await pruneLocal(classes[index], plan, now);
      result.push({ id, keep, held, eligible: remove.length, bytes: remove.reduce((n,t) => n+t.bytes, 0) });
    } catch (e) { result.push({ id, blocked: e.code || e.message }); }
  }
  console.log(JSON.stringify({ date: new Date(now), apply, digest, result }, null, 2));
  if (result.some(r => r.blocked || r.held.length)) process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error('Retention stopped', e.code || e.message); process.exitCode = 1; });
}
