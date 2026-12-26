// The only production roots are defined by the native backup selector.
// Preview and apply both inspect an entire class before unlinking any of it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir, realpath, rmdir, unlink, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { completion, timestamp, receipt, inventoryLock, atomicJSON, policy } from './completion.mjs';
import { checkLinks, inspectSnapshot, parseManifest, sources, sourceIds } from './backup-native.mjs';

import {wallabagStatus,wallabagPayload} from '../pack/membership.mjs';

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

async function safeDir(path, device) {
  const st = await lstat(path);
  ensure(st.isDirectory() && st.uid === process.getuid() && !(st.mode & 0o022) &&
    (!device || st.dev === device) && await realpath(path) === resolve(path), 'unsafe-directory');
  return st;
}

async function inspectTree(spec, name, now) {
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
        ensure(info.uid===root.uid && info.isFile() && info.dev===root.dev && !(info.mode & 0o022), 'unsafe-file');
        await checkLinks(spec,dir,file,info);
        // Unlinking the daily half of a known Sunday pair changes ctime.
        stats.set(file, [info.dev, info.ino, info.size, info.mtimeMs,
          ['weekly','core'].includes(spec.id) ? info.mode : info.ctimeMs]);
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
  try {
    if (completion(spec,dir,manifest,entries,now).length) allowed.add(receipt);
  } catch (error) {
    if (error.code === 'ENOENT' && error.path === join(dir,receipt)) throw Error('missing-receipt');
    throw error;
  }
  if (spec.complete) allowed.add('COMPLETE');
  ensure([...stats.keys()].every(f => allowed.has(f)) &&
    subdirs.every(d => [...stats.keys()].some(f => f.startsWith(d+'/'))), 'unexpected-content');
  for (const [file, hash] of entries) {
    ensure(stats.has(file) && (!['core','weekly','community','vikunja'].includes(spec.id) || stats.get(file)[2]>0), 'missing-payload');
    {
      const digest = createHash('sha256');
      for await (const chunk of createReadStream(join(dir, file))) digest.update(chunk);
      ensure(digest.digest('hex') === hash, 'checksum');
    }
  }
  const fingerprint = createHash('sha256').update(JSON.stringify([st.dev, st.ino, st.ctimeMs, manifest, ...stats])).digest('hex');
  const wallabagDigest = spec.id === 'pack' ? entries.find(([file])=>file===wallabagPayload)?.[1] : undefined;
  return { name, fingerprint, bytes, latest, files: [...stats.keys()], subdirs, wallabagDigest };
}

async function inventory(spec, now) {
  await safeDir(spec.root);
  const names = (await readdir(spec.root)).filter(n => spec.pattern.test(n));
  const held = [], keep = [], remove = [];
  const cap=spec.id==='core'?7:spec.id==='weekly'?4:Infinity;
  for (const name of names.sort((a,b)=>timestamp(b)-timestamp(a)||b.localeCompare(a))) {
    try {
      const tree = await inspectTree(spec, name, now);
      ensure(tree.latest <= now, 'clock');
      const expired=tree.latest<=now-spec.days*day;
      if (expired || keep.length>=cap) remove.push(tree);
      else keep.push(tree);
    } catch (e) { held.push({ name, reason: e.code || e.message }); }
  }
  return { held, keep, remove };
}

async function qualify(spec, now, { held, keep, remove }) {
  // Old standalone Wallabag archives are replaced by the current pack. Weekly
  // hardlinks have separate slots. Never use an expired copy as a safety floor.
  let replacements;
  if (spec.id === 'wallabag') {
    ensure(wallabagStatus==='required','standalone-retirement-requires-review');
    const backups = await planLocal({ ...pack, days: 14 }, now);
    ensure(!backups.held.length && backups.retained.length >= 2, 'missing-pack');
    replacements=backups.retained;
    const current = await inspectSnapshot(pack, now);
    ensure(current.files.includes(join(current.directory, wallabagPayload)), 'missing-wallabag');
  } else {
    const interval = spec.id === 'weekly' ? 8 * day : 36 * 3600000;
    const valid = keep.filter(t => timestamp(t.name) > now - spec.days * day)
      .sort((a,b) => timestamp(b.name) - timestamp(a.name));
    ensure(valid.length >= 2 && timestamp(valid[0].name) >= now - interval, 'insufficient-fresh-copies');
    if (spec.id === 'pack' && wallabagStatus === 'required') {
      // Encryption is randomized on each run. A copied ciphertext, even in a
      // second directory with a fresh timestamp, is one recovery point.
      const independent = new Set(valid.map(item=>item.wallabagDigest).filter(Boolean));
      ensure(independent.size >= 2, 'insufficient-independent-wallabag');
    }
    if (spec.id !== 'weekly') await inspectSnapshot(spec, now);
  }
  return { id: spec.id, policy, ...(replacements ? {replacements} : {}), days:spec.days, root:spec.root, keep:keep.length,
    retained:keep.map(({name,fingerprint})=>({name,fingerprint})),held,remove:remove.reverse() };
}

export async function planLocal(spec, now = Date.now()) {
  return qualify(spec, now, await inventory(spec, now));
}

// Keep diagnostics when the two-copy floor or latest selection fails.
// A blocked review never returns a removal list. Execution still requires a
// complete planLocal() and reinspection, even for an unblocked review.
export async function reviewLocal(spec, now = Date.now()) {
  let scanned;
  try {
    scanned = await inventory(spec, now);
    return await qualify(spec, now, scanned);
  } catch (error) {
    return { id:spec.id, blocked:error.code || error.message || 'failed',
      held:scanned?.held, keep:scanned?.keep.length };
  }
}

// Never serialize exceptions, backup names or file paths into job output.
const categories = new Set(['missing-receipt','invalid-verification-receipt','unsafe-receipt',
  'unsafe-file','unsafe-directory','checksum','missing-payload','unexpected-membership','clock','incomplete','unexpected-content']);
export function summarizeLocal({id,blocked,held,keep,eligible}) {
  const summary={id,blocked:!!blocked,held:held?.length ?? null,keep,eligible};
  if (held?.length) {
    const reasons={};
    for (const {reason} of held) {
      const key=categories.has(reason) ? reason : 'other';
      reasons[key]=(reasons[key] || 0)+1;
    }
    summary.reasons=reasons;
  }
  return summary;
}

export async function pruneLocal(spec, plan, now = Date.now()) {
  const next = await planLocal(spec, now);
  ensure(JSON.stringify(plan) === JSON.stringify(next), 'plan-changed');
  ensure(!next.held.length, 'unresolved-hold');
  for (const item of next.remove) {
    if(spec.id==='wallabag'){
      const fresh=await planLocal({...pack,days:14},now);
      ensure(!fresh.held.length&&JSON.stringify(fresh.retained)===JSON.stringify(next.replacements),'replacement-changed');
    }
    const tree = await inspectTree(spec, item.name, now);
    ensure(tree.fingerprint === item.fingerprint, 'changed');
    const dir = join(spec.root, item.name);
    // Never use recursive rm. Leave a failed partial generation for review.
    for (const file of tree.files) await unlink(join(dir, file));
    for (const subdir of tree.subdirs) await rmdir(join(dir, subdir));
    await rmdir(dir);
  }
}

export function checkReceipts(offsite, recovery, now) {
  const age = x => now - Date.parse(x.date);
  ensure(offsite.policy===policy && offsite.scope==='native-app-snapshots' &&
    JSON.stringify(offsite.sourceIds)===JSON.stringify(sourceIds) &&
    /^[a-f0-9]{64}$/.test(offsite.selectionHash) &&
    offsite.retention?.policy==='7 daily + 4 weekly, capped at 28 days','offsite-policy');
  ensure(recovery.policy===policy && recovery.scope==='representative' && recovery.results?.length===2,'recovery-policy');
  ensure(offsite.status === 'uploaded-and-metadata-checked' && offsite.sourceCount === sources.length &&
    /^[a-f0-9]{64}$/.test(offsite.snapshot) && offsite.retention?.metadataChecked === true &&
    offsite.retention.kept >= 2 && age(offsite) >= 0 && age(offsite) < 36 * 3600000, 'offsite-guard');
  ensure(recovery.status === 'passed' && age(recovery) >= 0 && age(recovery) < 8 * day &&
    ['freshrss-native-restore','storagebox-encrypted-roundtrip'].every(id =>
      recovery.results?.some(item => item.id === id && item.status === 'passed')), 'recovery-guard');
}

export function requireAttempt(offsite,attempt) {
  ensure(attempt.policy===policy && attempt.status==='passed' && attempt.date===offsite.date &&
    attempt.selectionHash===offsite.selectionHash, 'incomplete-upload');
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
  inventoryLock(sources[0].root);
  const now = Date.now();
  const read = async path => JSON.parse(await readFile(path, 'utf8'));
  if (apply) {
    const offsite=await read('/opt/utilibre/storagebox/private/last-success.json');
    checkReceipts(offsite,await read('/var/lib/utilibre-maintenance/recovery.json'),now);
    requireAttempt(offsite,await read('/opt/utilibre/storagebox/private/upload-attempt.json'));
  }
  if (apply) await rehearse();
  const plans = [];
  for (const spec of classes) plans.push(await reviewLocal(spec, now));
  const digest = planDigest(plans);
  if (supervised) ensure(digest === expected, 'reviewed-plan-changed');
  const result = [];
  const blocked = plans.some(p => p.blocked || p.held.length);
  for (const [index, plan] of plans.entries()) {
    if (plan.blocked) { result.push(plan); continue; }
    const { id, keep, held, remove } = plan;
    try {
      if (apply && !blocked && remove.length) await pruneLocal(classes[index], plan, now);
      result.push({ id, keep, held, eligible: remove.length, bytes: remove.reduce((n,t) => n+t.bytes, 0) });
    } catch (e) { result.push({ id, blocked: e.code || e.message }); }
  }
  const summary=result.map(summarizeLocal);
  console.log(JSON.stringify({date:new Date(now),apply,digest,result:summary},null,2));
  if (apply) return summary;
  if (result.some(r => r.blocked || r.held.length)) process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const start = new Date().toISOString();
  const attempt = process.argv[2]==='--scheduled'||process.argv[2]==='--apply';
  const record=(status,result=[])=>{
    if(attempt && process.getuid()===0) atomicJSON('/var/lib/utilibre-maintenance/retention.json',
      {policy,start,date:new Date().toISOString(),status,result});
  };
  main().then(result=>{
    if (!result) return;
    if(result.some(r=>r.held||r.blocked)) process.exitCode=1;
    record(process.exitCode?'blocked':'passed',result);
  }).catch(()=>{process.exitCode=1;record('failed');console.error('Retention stopped. Review private job evidence.');});
}
