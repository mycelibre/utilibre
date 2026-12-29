import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, utimes, readFile, readdir, symlink, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { classes, day, planLocal, pruneLocal, checkReceipts, planDigest } from './local-retention.mjs';
import { applyBoundedRetention, boundedPlan } from './retention.mjs';

import { policy } from './completion.mjs';
import { sourceIds } from './backup-native.mjs';
const now = Date.parse('2026-12-22T11:00:00Z');
const iso = age => new Date(now - age * day).toISOString();
const name = age => iso(age).replace(/[:.]/g,'-');
async function sandbox(t) {
  const root = await mkdtemp(join(tmpdir(), 'utilibre-retention-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
async function fixture(t) {
  const root = await sandbox(t);
  const spec = { ...classes.find(s => s.id === 'community'), id:'fixture', root };
  const path = age => join(root, name(age));
  const live = join(root, 'fictional-live');
  await writeFile(live, 'Fictional client 23\n');
  await copyFile(live, join(root, 'export'));
  for (const age of [20, 14, 13, 1, 0]) {
    if (age === 1) await writeFile(live, 'empty\n');
    const dir = path(age), time = new Date(iso(age));
    await mkdir(dir, { mode: 0o700 });
    await copyFile(live, join(dir, 'db'));
    const digest = createHash('sha256').update(await readFile(live)).digest('hex');
    await writeFile(join(dir, 'SHA256SUMS'), digest + '  db\n');
    for (const f of ['SHA256SUMS','db','']) await utimes(join(dir, f), time, time);
  }
  return { root, spec, path, live };
}

test('rehearsal distinguishes live deletion, retained recovery, expiry and independent exports', async t => {
  const { root, spec, path, live } = await fixture(t);
  const target = join(root, 'isolated-restore');
  async function restore(age) {
    await copyFile(join(path(age), 'db'), target);
    return readFile(target, 'utf8');
  }
  const plan = await planLocal(spec, now);
  assert.deepEqual(plan.remove.map(x => x.name), [name(20), name(14)]);
  assert.equal(await restore(14), 'Fictional client 23\n');
  assert.equal(await restore(0), 'empty\n');
  await pruneLocal(spec, plan, now);
  await assert.rejects(restore(14), { code: 'ENOENT' });
  assert.equal(await restore(13), 'Fictional client 23\n');
  // Apply known deletions in the isolated restore before reopening it.
  await writeFile(target, 'empty\n');
  assert.equal(await readFile(target,'utf8'), await readFile(live,'utf8'));
  assert.equal(await readFile(join(root,'export'),'utf8'), 'Fictional client 23\n');
  assert.equal((await planLocal(spec, now)).remove.length, 0);
});

test('a same-size replacement changes the supervised cleanup digest even at equal counts', async t => {
  const { spec, path } = await fixture(t);
  const first = await planLocal(spec, now);
  assert.equal(planDigest([first]), planDigest([await planLocal(spec, now + 1000)]));
  const content = 'Fictional client 24\n';
  const dir = path(20), time = new Date(iso(20));
  await writeFile(join(dir,'db'), content);
  await writeFile(join(dir,'SHA256SUMS'), createHash('sha256').update(content).digest('hex') + '  db\n');
  for (const f of ['SHA256SUMS','db','']) await utimes(join(dir,f), time, time);
  const changed = await planLocal(spec, now);
  assert.deepEqual(first.remove.map(t => t.bytes), changed.remove.map(t => t.bytes));
  assert.notEqual(planDigest([first]), planDigest([changed]));
  await assert.rejects(pruneLocal(spec, first, now), /plan-changed/);
});

test('rejects changed plans, foreign files, partial or redirected generations and a stale source', async t => {
  const { root, spec, path, live } = await fixture(t);
  const plan = await planLocal(spec, now);
  await writeFile(join(path(14),'extra'), 'hold');
  await symlink(live, join(path(20),'alias'));
  await mkdir(path(18));
  await mkdir(join(root, 'linkding-20260101T000000Z'));
  const check = await planLocal(spec, now);
  assert.equal(check.held.length, 3);
  assert.deepEqual(check.remove, []);
  await assert.rejects(pruneLocal(spec, plan, now), /plan-changed/);
  assert.ok((await readdir(path(20))).includes('db'));
  await assert.rejects(planLocal(spec, now + 3*day), /insufficient/);
  await writeFile(join(path(0),'db'), 'bad checksum');
  await assert.rejects(planLocal(spec, now), /checksum/);
});

test('all scheduled classes have finite ceilings and require recent backup and recovery receipts', () => {
  assert.deepEqual(classes.map(c=>c.id).sort(),[...sourceIds,'weekly','wallabag'].sort());
  assert.ok(classes.every(s => [7,14,28].includes(s.days)));
  const backup = { policy,sourceIds,scope:'native-app-snapshots',selectionHash:'b'.repeat(64), status: 'uploaded-and-metadata-checked', date: iso(1), snapshot: 'a'.repeat(64),
    sourceCount: sourceIds.length, retention: { policy:'7 daily + 4 weekly, capped at 28 days',metadataChecked: true, kept: 7 } };
  const recovery = { policy,scope:'representative',date: iso(5), status: 'passed', results:
    ['freshrss-native-restore','storagebox-encrypted-roundtrip'].map(id => ({id, status:'passed'})) };
  checkReceipts(backup, recovery, now);
  for(const change of [{sourceIds:['wrong',...sourceIds.slice(1)]},{scope:'partial'},{policy:'old'}])
    assert.throws(()=>checkReceipts({...backup,...change},recovery,now));
  for (const date of [iso(-1), iso(2), 'bad']) assert.throws(() => checkReceipts({ ...backup,date }, recovery, now));
  for (const change of [{ date:iso(8) }, { results:[] }, { status:'failed' }])
    assert.throws(() => checkReceipts(backup, { ...recovery,...change }, now));
});

test('a sparse remote schedule cannot keep an ancient weekly copy or discard its sole replacement', () => {
  const snap = (c, age) => ({ hostname:'utilibre-vm', tags:['native-app-snapshots'], id:c.repeat(64), time:iso(age) });
  const group = keep => JSON.stringify([{ host:'utilibre-vm', tags:['native-app-snapshots'], keep }]);
  const fresh = snap('a',0), old = snap('b',28);
  assert.throws(() => boundedPlan(group([fresh,old]),fresh.id,now), /another/);
  assert.throws(() => boundedPlan(group([fresh,snap('d',-1)]),fresh.id,now), /clock/);
  assert.deepEqual(boundedPlan(group([fresh,snap('c',1),old]),fresh.id,now).remove,[old.id]);
});

test('real encrypted Restic rehearsal restores before/after deletion and loses expired snapshot access', async t => {
  const dir = await sandbox(t);
  const file = join(dir,'fictional.txt');
  const run = args => execFileSync('restic',['--repo',join(dir,'repo'),'--no-cache',...args],{
    stdio:['ignore','pipe','pipe'], encoding:'utf8', timeout:30000,
    env:{ PATH:process.env.PATH, TMPDIR:dir, TZ:'UTC', GOMAXPROCS:'2', RESTIC_PASSWORD:'fictional-local-only' } });
  run(['init','--quiet']);
  for (const age of [39, 3, 0]) {
    await writeFile(file,age === 0 ? 'removed' : 'fictional record');
    run(['backup','--host','utilibre-vm','--tag','native-app-snapshots','--time',iso(age).slice(0,19).replace('T',' '),file]);
  }
  run(['backup','--host','other','--tag','other',file]);
  const snapshots = () => JSON.parse(run(['snapshots','--json']));
  const [old, before, latest] = snapshots().filter(s => s.hostname === 'utilibre-vm').sort((a,b) => a.time.localeCompare(b.time));
  const restore = id => run(['restore',id,'--target',join(dir,'restore'),'--verify','--quiet']);
  const result = applyBoundedRetention(run,latest.id,now);
  assert.deepEqual(result.removed,[old.id]);
  const remaining = snapshots();
  assert.ok(remaining.some(s => s.hostname === 'other'));
  assert.deepEqual(remaining.filter(s => s.hostname === 'utilibre-vm').map(s => s.id).sort(),
    [before.id, latest.id].sort());
  for (const s of [before,latest]) {
    restore(s.id);
    assert.equal(await readFile(join(dir,'restore',file),'utf8'), s === before ? 'fictional record' : 'removed');
  }
  run(['check','--read-data','--quiet']);
  // A full ID can trigger retries of a missing object on older Restic.
  // Resolve a unique prefix via the snapshot index instead. A timeout,
  // ambiguity or lock failure must not qualify as a missing snapshot.
  const retired = old.id.slice(0, 32);
  assert.ok(!remaining.some(s => s.id.startsWith(retired)));
  assert.throws(() => restore(retired), error =>
    error.status > 0 && !error.signal && !/lock/i.test(error.stderr) &&
    /no matching ID|no (matching )?snapshot (found|with)|snapshot.*not found|failed to (find|load) snapshot.*no such file/i.test(error.stderr));
});
