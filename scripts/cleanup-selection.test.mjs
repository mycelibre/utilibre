import test from 'node:test';
import assert from 'node:assert/strict';
import { oldEnough, retirableDangling, disposableCache, needsCacheReclaim, pressureCache, pressurePlan, pressureFilters, verifyPressurePreview } from './cleanup-selection.mjs';
const now = Date.parse('2026-10-28T00:00:00Z');
const image = () => ({ Id: 'sha256:' + 'a'.repeat(64), RepoTags: [], RepoDigests: [], Created: '2026-10-10T00:00:00Z' });
test('dangling retirement preserves references and recent or ambiguous images', () => {
  assert(retirableDangling(image(), new Set(), now));
  assert(!retirableDangling(image(), new Set([image().Id]), now));
  for (const changed of [{ RepoTags: ['rollback:pinned'] }, { RepoDigests: ['upstream@sha256:abc'] },
    { RepoTags: undefined }, { RepoDigests: undefined }, { Created: 'unknown' },
    { Created: '2026-10-29T00:00:00Z' }, { Created: '2026-10-22T00:00:00Z' }, { Id: 'abc' }]) {
    assert(!retirableDangling({ ...image(), ...changed }, new Set(), now), JSON.stringify(changed));
  }
});
test('unknown ages and zero-length units never establish old cache', () => {
  for (const age of ['unknown', 'yesterday', '0 months ago', '0 weeks ago', '11 hours ago']) assert(!oldEnough(age, 12));
  assert(oldEnough('12 hours ago', 12));
  assert(!oldEnough('6 days ago', 168)); assert(oldEnough('1 week ago', 168));
});
test('normal cleanup remains limited to large unshared reclaimable build records', () => {
  const row = { Reclaimable: true, Shared: false, Type: 'regular', LastUsedAt: '2 days ago' };
  assert(disposableCache(row, false, 60 * 1024 ** 2));
  assert(!disposableCache(row, false, 1024));
  for (const change of [{ Reclaimable: false }, { Shared: true }, { Type: 'source.local' }, { LastUsedAt: '1 hour ago' }])
    assert(!disposableCache({ ...row, ...change }, false, 60 * 1024 ** 2));
});
test('older build cleanup excludes active, recent, mutable cache mounts and helper records', () => {
  const row = { Reclaimable: true, Shared: true, Type: 'regular', LastUsedAt: '2 weeks ago' };
  assert(disposableCache(row, true, 1));
  assert(disposableCache({ ...row, Type: 'source.local' }, true, 1));
  for (const change of [{ Reclaimable: false }, { LastUsedAt: '6 days ago' },
    ...['exec.cachemount', 'frontend', 'internal', 'source.git.checkout', 'unknown'].map(Type => ({ Type }))])
    assert(!disposableCache({ ...row, ...change }, true, 1));
});
test('scheduled cache cleanup runs only below the 80 GiB reserve', () => {
  const gib = 1024 ** 3;
  assert(needsCacheReclaim(79 * gib));
  assert(!needsCacheReclaim(80 * gib));
  assert(!needsCacheReclaim(90 * gib));
  assert(!needsCacheReclaim(-1));
  assert(!needsCacheReclaim(NaN));
});

test('pressure cleanup only adds confirmed immutable regular records unused for three days', () => {
  const row = { Reclaimable: true, Shared: true, Mutable: false, Type: 'regular', LastUsedAt: '3 days ago' };
  assert(pressureCache(row));
  assert(pressureCache({ ...row, Shared: false, LastUsedAt: '72 hours ago' }));
  for (const change of [{ Mutable: true }, { Mutable: undefined }, { Shared: undefined },
    { Reclaimable: false }, { LastUsedAt: '71 hours ago' }, { LastUsedAt: 'unknown' },
    ...['source.local','source.git.checkout','exec.cachemount','internal','frontend','unknown'].map(Type => ({ Type }))])
    assert(!pressureCache({ ...row, ...change }));
});

test('engine preview must match bounded exact regular cache IDs before shared cache can be released', () => {
  const a = { ID:'a'.repeat(25), Reclaimable:true, Mutable:false, Shared:true, Type:'regular', LastUsedAt:'5 days ago' };
  const b = { ...a, ID:'b'.repeat(25) };
  assert.deepEqual(pressureFilters([a,b]), ['--filter',`id~=^(${a.ID}|${b.ID})$`,'--filter','type=regular']);
  verifyPressurePreview([a,b], [b,a]);
  for (const bad of [[],[a],[a,a],[a,b,{ ...a, ID:'c'.repeat(25) }],[a,{ ...b, ID:'c'.repeat(25) }],
    [a,{ ...b, ID:'.*' }],[a,{ ...b, Type:'frontend' }],[a,{ ...b, Reclaimable:false }]]) {
    assert.throws(() => verifyPressurePreview([a,b], bad));
  }
});

test('keep ancestors of recent or active steps and reject incomplete inventories', () => {
  const base = { ID:'a'.repeat(25), Reclaimable:true, Mutable:false, Shared:true, Type:'regular',
    LastUsedAt:'5 days ago', Parents:null, UsageCount:1 };
  const branch = { ...base, ID:'b'.repeat(25), Parents:[base.ID] };
  const recent = { ...branch, ID:'c'.repeat(25), Parents:[branch.ID], LastUsedAt:'30 hours ago' };
  const old = { ...branch, ID:'d'.repeat(25) };
  assert.deepEqual(pressurePlan([base,branch,recent,old],72),[old]);
  assert.equal(pressurePlan([base,branch,recent,old],24).length,4);
  assert.deepEqual(pressurePlan([base,branch,{ ...recent,Reclaimable:false },old],24),[old]);
  for (const invalid of [[branch],[base,base],[{ ...base, Parents:undefined }],[{ ...base, UsageCount:NaN }]])
    assert.throws(() => pressurePlan(invalid,72));
  assert.throws(() => verifyPressurePreview([base],[{ ...base,UsageCount:2 }]));
  assert.throws(() => verifyPressurePreview([base],[{ ...base,LastUsedAt:'1 hour ago' }]));
});
