import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheSelection, checkCacheBatches, oldEnough, retirableDangling, disposableCache, needsCacheReclaim, pressureCache, pressurePlan, pressureFilters, verifyPressurePreview } from './cleanup-selection.mjs';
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

const store={owner:'engine',builder:'local',disk:'disk',store:'one',complete:true};
const cache=(name,age='5 days ago',parents=[])=>({
  ID:name.repeat(25),Type:'regular',Shared:false,Mutable:false,Reclaimable:true,
  LastUsedAt:age,UsageCount:1,Size:'88MB',CreatedAt:'2026-01-01T00:00:00Z',Parents:parents.map(x=>x.ID)
});

test('the additional selection keeps an 88 MB parent and every shared ancestor',()=>{
  const base={...cache('a','12 days ago'),Shared:true};
  const parent=cache('b','5 days ago',[base]), recent=cache('c','2 hours ago',[parent]);
  const spare=cache('d','9 days ago',[base]);
  const rows=[base,parent,recent,spare];
  for(const options of [{pressureOnly:true},{},{olderBuilds:true},{recover:true}])
    assert.deepEqual(cacheSelection(rows,store,options).selected,[spare]);
  for(const change of [{disk:null},{builder:''},{store:''},{owner:null},{complete:false}])
    assert.throws(()=>cacheSelection(rows,{...store,...change}));
  assert.throws(()=>cacheSelection([{...parent,Parents:[parent.ID]}],store));
  assert.throws(()=>cacheSelection([recent],store));
  assert.deepEqual(cacheSelection([{...spare,Parents:null,Consumers:['active']}],store).selected,[]);
});

test('each mode requires an exact independent preview immediately before its effect',()=>{
  const row=cache('a','9 days ago');
  for(const options of [{pressureOnly:true},{},{olderBuilds:true},{recover:true}]){
    const plan=cacheSelection([row],store,options);
    for(const delta of [{ID:'b'.repeat(25)},{Parents:[row.ID]},{UsageCount:7},{CreatedAt:null},
      {Mutable:true},{Consumers:['active']},{Owner:'other'},{Reclaimable:false},{Size:'1MB'}]){
      let effects=0;
      assert.throws(()=>checkCacheBatches(plan,{reachedTarget:()=>false,context:()=>store,
        records:filter=>filter?[{...row,...delta}]:[row],prune:()=>effects++}));
      assert.equal(effects,0);
    }
  }
});

test('a later batch cannot trust stale ownership, an interrupted removal or a new consumer',()=>{
  const old=cache('a'), spare=cache('b','20 hours ago');
  const plan=cacheSelection([old,spare],store,{pressureOnly:true});
  assert.equal(plan.batches.length,2);
  for(const change of ['clean','consumer','owner','builder','disk','store','partial','origin']){
    let rows=[old,spare],step=0;
    const calls=[];
    const run=()=>checkCacheBatches(plan,{
      context:()=>step&&Object.hasOwn(store,change)?{...store,[change]:'new'}:store,
      reachedTarget:()=>false,
      records:filter=>{
        if(!filter)return rows;
        calls.push('preview');
        return [step?spare:old];
      },
      prune:()=>{
        calls.push('effect');
        step++;
        rows=step===2?[]:change==='partial'?[old,spare]:change==='consumer'?[spare,cache('c','2 hours ago',[spare])]:
          change==='origin'?[{...spare,CreatedAt:'different'}]:[spare];
      }
    });
    if(change==='clean'){run();assert.deepEqual(calls,['preview','effect','preview','effect']);}
    else {assert.throws(run);assert.deepEqual(calls,['preview','effect']);}
    if(change==='consumer')assert.throws(run);
  }
});

test('a replaced batch, a retained consumer or an ambiguous origin stops the affected path',()=>{
  const base=cache('a'),leaf=cache('b','2 hours ago',[base]),spare=cache('c');
  for(const delta of [{Owner:null},{Owner:'elsewhere'},{Shared:true},{CreatedAt:''},{Consumers:null}]){
    assert.deepEqual(cacheSelection([{...base,...delta}],store,{pressureOnly:true}).selected,[]);
  }
  const plan=cacheSelection([base,leaf,spare],store,{pressureOnly:true});
  plan.batches[0].part=[base];
  let calls=0;
  assert.throws(()=>checkCacheBatches(plan,{context:()=>store,reachedTarget:()=>false,
    records:filter=>filter?[base]:plan.rows,prune:()=>calls++}),/plan changed/);
  assert.equal(calls,0);
});

test('a consumer appearing outside a later large preview blocks the second batch',()=>{
  const rows=Array.from({length:2001},(_,i)=>({...cache('a'),ID:String(i).padStart(25,'0')}));
  const plan=cacheSelection(rows,store,{pressureOnly:true});
  let effects=0,reads=0;
  const last=rows.at(-1);
  assert.throws(()=>checkCacheBatches(plan,{context:()=>store,reachedTarget:()=>false,
    records:filter=>{
      if(!effects)return filter?rows.slice(0,2000):rows;
      if(filter)return [last];
      if(++reads<3)return [last];
      return [last,cache('z','2 hours ago',[last])];
    },prune:()=>effects++}),/inventory changed/);
  assert.equal(effects,1);
});

test('a batch cannot run with an unknown reserve or a weaker filter than its preview',()=>{
  const row=cache('a');
  for(const options of [{pressureOnly:true},{recover:true}]){
    const plan=cacheSelection([row],store,options);
    const [batch]=plan.batches;
    assert.deepEqual(batch.prune.filter(x=>x!=='--all'),batch.preview);
    for(const unknown of [null,undefined,NaN,'no']){
      let effects=0;
      assert.throws(()=>checkCacheBatches(plan,{context:()=>store,reachedTarget:()=>unknown,
        records:()=>[row],prune:()=>effects++}));
      assert.equal(effects,0);
    }
  }
});

test('combined selection refuses malformed modes and ambiguous age or ownership',()=>{
  const row=cache('a');
  for(const field of ['recover','pressureOnly','olderBuilds']){
    assert.throws(()=>cacheSelection([row],store,{[field]:'false'}));
  }
  for(const delta of [{Reclaimable:'true'},{CreatedAt:'unknown'},{LastUsedAt:'9'.repeat(320)+' days ago'}]){
    assert.deepEqual(cacheSelection([{...row,...delta}],store,{pressureOnly:true}).selected,[]);
  }
});
