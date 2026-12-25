// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, utimes, rm, link, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evidence, inventoryLock, sha, receipt, policy } from './completion.mjs';
import { inspectSnapshot, sources, selectAll } from './backup-native.mjs';
import { classes, reviewLocal, summarizeLocal, day, planLocal, pruneLocal, requireAttempt } from './local-retention.mjs';

const now=Date.parse('2027-01-18T12:00:00Z');
async function sandbox(t) {
  const root=await mkdtemp(join(tmpdir(),'native-fixture-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return root;
}

for(const [id,payload] of Object.entries({
  identity:['identity.dump','data.tar.gz','private-config.tar.gz'],
  kitchenowl:['database.db','files-and-private.tar.gz'],
  newsletters:['kill-the-newsletter.db','files-and-private.tar.gz'],
  wishlist:['prod.db','files-and-private.tar.gz']
})) test(id+' requires generation-specific restore verification',async t=>{
  const root=await sandbox(t), spec={...classes.find(s=>s.id===id),root};
  const text='fixture', hash=sha(text);
  const manifest=id==='identity'?payload.map(f=>hash+'  '+f+'\n').join(''):
    JSON.stringify(Object.fromEntries(payload.map(f=>[f,hash])));
  const dir=age=>join(root,new Date(now-age*day).toISOString().replace(/[:.]/g,'-'));
  const verified=age=>evidence(id,dir(age),sha(manifest),new Date(now-age*day).toISOString());
  for(const age of [20,1,0]){
    const path=dir(age),time=new Date(now-age*day);
    await mkdir(path);
    for(const f of payload)await writeFile(join(path,f),text);
    await writeFile(join(path,spec.marker),manifest);
    if(age)await writeFile(join(path,receipt),JSON.stringify(verified(age)),{mode:0o600});
    for(const f of [...payload,spec.marker,...age?[receipt]:[],''])await utimes(join(path,f),time,time);
  }
  const file=join(dir(0),receipt);
  await assert.rejects(inspectSnapshot(spec,now));
  await assert.rejects(planLocal(spec,now),/insufficient/);
  // The missing receipt must still be counted when the replacement floor fails.
  const blocked=await reviewLocal(spec,now);
  assert.equal(blocked.blocked,'insufficient-fresh-copies');
  assert.equal(blocked.remove,undefined);
  assert.deepEqual(summarizeLocal(blocked),{
    id,blocked:true,held:1,keep:1,eligible:undefined,reasons:{'missing-receipt':1}
  });
  for(const changes of [{source:'other'},{manifest:hash},{result:'failed'},verified(1),{scope:'wrong'},{checkedAt:new Date(now+1).toISOString()},{verifier:0}]){
    await writeFile(file,JSON.stringify({...verified(0),...changes}),{mode:0o600});
    await assert.rejects(inspectSnapshot(spec,now),/receipt/);
    await assert.rejects(planLocal(spec,now));
    assert.equal(await readFile(join(dir(20),payload[0]),'utf8'),text);
  }
  await writeFile(file,JSON.stringify(verified(0)));
  await utimes(file,new Date(now),new Date(now));
  await utimes(dir(0),new Date(now),new Date(now));
  assert.ok((await inspectSnapshot(spec,now)).files.includes(file));
  const plan=await planLocal(spec,now);
  assert.deepEqual(await reviewLocal(spec,now),plan);
  assert.deepEqual(summarizeLocal({...plan,eligible:plan.remove.length}),{id,blocked:false,keep:2,held:0,eligible:1});
  assert.equal(plan.keep,2);assert.equal(plan.remove.length,1);
  await pruneLocal(spec,plan,now);
  assert.equal((await planLocal(spec,now)).remove.length,0);
});

test('exclusive inventory lock, retries and last-success fence',async t=>{
  const root=await sandbox(t),release=inventoryLock(root);
  assert.throws(()=>inventoryLock(root),/busy/);release();inventoryLock(root)();
  let calls=0;
  const result=await selectAll(sources,async({id})=>{
    if(id==='identity'){calls++;throw Error('interrupted');}
    return {id};
  });
  assert.equal(calls,2);assert.deepEqual(result.problems.map(p=>p.source),['identity']);
  await assert.rejects(selectAll(sources.map(()=>sources[0]),async({id})=>({id})),/incomplete/);
  const ok={selectionHash:sha('fixture'),policy,date:'2027-01-01',status:'passed'};
  requireAttempt(ok,ok);
  for(const status of ['pending','failed']) assert.throws(()=>requireAttempt(ok,{...ok,status}));
});

test('multiple same-day copies use generation names, not equal mtimes. Sunday links expire independently',async t=>{
  const root=await sandbox(t);
  const spec={...classes[0],root}, weekly={...classes.find(s=>s.id==='weekly'),root};
  const time=new Date(now-1);
  for(let n=0;n<10;n++){
    const suffix='20270117-10000'+n;
    const d=join(root,'daily-'+suffix),w=join(root,'weekly-'+suffix);
    await mkdir(d);await mkdir(w);
    const payload=['files/configuration.tar.gz','files/freshrss-data.tar.gz','postgres/freshrss.dump'];
    for(const p of [d,w])for(const sub of ['files','postgres'])await mkdir(join(p,sub));
    for(const f of payload)await writeFile(join(d,f),'db');
    await writeFile(join(d,'SHA256SUMS'),payload.map(f=>sha('db')+'  '+f+'\n').join(''));
    for(const f of [...payload,'SHA256SUMS']){
      await link(join(d,f),join(w,f)); await utimes(join(d,f),time,time);
    }
    for(const p of [d,w])for(const sub of ['','files','postgres'])await utimes(join(p,sub),time,time);
  }
  const daily=await planLocal(spec,now),sun=await planLocal(weekly,now);
  assert.equal(daily.remove.length,3);assert.equal(sun.remove.length,6);
  assert.equal(daily.remove[0].name,'daily-20270117-100000');
  await pruneLocal(spec,daily,now);await pruneLocal(weekly,sun,now);
  assert.equal((await planLocal(spec,now)).keep,7);
  assert.equal((await planLocal(weekly,now)).keep,4);
});

test('foreign core hard links and a newer unfinished set block upload and rotation',async t=>{
  const root=await sandbox(t), spec={...classes[0],root};
  const files=['files/configuration.tar.gz','files/freshrss-data.tar.gz','postgres/freshrss.dump'];
  for(const name of ['daily-20270118-100000','daily-20270117-100000','daily-20270111-100000']){
    const dir=join(root,name);
    for(const folder of ['files','postgres'])await mkdir(join(dir,folder),{recursive:true});
    for(const file of files)await writeFile(join(dir,file),'sample');
    await writeFile(join(dir,spec.marker),files.map(f=>sha('sample')+'  '+f+'\n').join(''));
    const time=new Date(name.includes('0111')?now-8*day:now-1);
    for(const file of [...files,spec.marker,'files','postgres',''])await utimes(join(dir,file),time,time);
  }
  const daily=join(root,'daily-20270118-100000');
  const twin=join(root,'weekly-20270118-100000');
  const alias=join(root,'unrelated');
  await link(join(daily,files[0]),alias);
  await assert.rejects(inspectSnapshot(spec,now));
  await assert.rejects(planLocal(spec,now));
  await rm(alias);
  await mkdir(join(twin,'files'),{recursive:true});
  await link(join(daily,files[0]),join(twin,files[0]));
  assert.equal((await inspectSnapshot(spec,now)).directory,daily);
  const old=join(root,'daily-20270110-100000');
  await mkdir(old);
  const held=await planLocal(spec,now);
  assert.equal(held.held.length,1);
  assert.equal(held.remove.length,1);
  await assert.rejects(pruneLocal(spec,held,now));
  await mkdir(join(root,'daily-20270118-110000'));
  await assert.rejects(inspectSnapshot(spec,now));
});

test('blocked inventory reports unknown counts and only approved failure categories',async t=>{
  const root=await sandbox(t);
  const missing=await reviewLocal({...classes[0],root:join(root,'not-there')},now);
  assert.equal(missing.blocked,'ENOENT');
  assert.equal(summarizeLocal(missing).held,null);
  const summary=summarizeLocal({id:'fixture',blocked:'failed',held:[
    {name:'synthetic',reason:'unapproved diagnostic'},{reason:'unsafe-file'},{reason:'unsafe-file'}]});
  assert.deepEqual(summary.reasons,{'unsafe-file':2,other:1});
  assert.doesNotMatch(JSON.stringify(summary),/diagnostic|synthetic/);
});
