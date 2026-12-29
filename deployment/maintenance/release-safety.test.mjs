// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import * as release from './release-evidence.mjs';
import {releaseGroup} from './language-final/release.mjs';

const hash=n=>String(n).repeat(64);
const now=Date.UTC(2026,0,1);
const at=n=>new Date(now+n*1000).toISOString();
function fixture(id='portal'){
  const account=id==='reader';
  const review={attempt:'a1',tools:hash(1),configuration:hash(2),withdrawals:hash(3),privacy:hash(4),
    admissions:hash(5),schema:'v2',dependencies:{worker:hash(6)},tests:['export','denial'],
    probes:['home','info'],assets:account?{}:{en:hash(7),es:hash(8)}};
  if(!account)review.languages={en:{test:'export',probe:'home'},es:{test:'denial',probe:'info'}};
  const target={id,commit:'a'.repeat(40),inputs:hash(1),patches:hash(2),source:hash(3),
    candidate:'sha256:'+hash(4),rollback:'sha256:'+hash(5),scopes:account?['task','sign-in','restore','edge']:['task','edge'],review};
  const binding=release.binding(target);
  const receipts=['built',...target.scopes.filter(s=>s!=='edge'),'released','edge','scan'].map((stage,i)=>({
    stage,id,image:target.candidate,report:hash(7),binding,at:at(i-15),expires:at(60),status:'passed',
    database:hash(8),databaseAt:at(-30),inventory:target.inputs,coverage:'complete',running:target.candidate,
    tests:['denial','export'],probes:['info','home']}));
  const observation=()=>({binding,attempt:'a1',configuration:hash(2),withdrawals:hash(3),privacy:hash(4),
    admissions:hash(5),tools:hash(1),source:hash(3),previous:target.rollback,candidate:target.candidate,
    schema:'v2',dependencies:{worker:hash(6)},assets:account?{}:{en:hash(7),es:hash(8)},
    tests:['denial','export'],probes:['info','home'],isolated:true,sourceAvailable:true});
  const approval={binding,attempt:'a1',at:at(-10),expires:at(15),status:'approved'};
  const state={activated:false,writes:false,effects:'held',compatible:true,drained:true,
    backup:hash(9),rehearsed:hash(9),retirement:'complete',policyPreserved:true};
  return {target,receipts,observation,approval,state};
}

test('the portal scan and exact probe and task evidence are separate',()=>{
  const {target,receipts}=fixture();
  const result=()=>release.assess(target,receipts,now);
  assert.equal(result().stage,'rescanned');
  receipts.find(r=>r.stage==='edge').probes=['home','home'];
  assert.deepEqual(result().pending,['edge']);
  receipts.find(r=>r.stage==='task').tests=['denial','denial'];
  assert.deepEqual(result().pending,['task']);
});

test('historical stage counts do not imply exact control identities were checked',()=>{
  const {target,receipts}=fixture();
  delete target.review;
  const previous=receipts.map(r=>({...r,binding:release.binding(target)}));
  assert.match(release.releaseSummary([target],previous,now),/rescanned 1.*Pending checks on 1.*without a reviewed test and probe list/);
  previous.find(r=>r.stage==='edge').probes=['info','info'];
  assert.deepEqual(release.assess(target,previous,now).pending,['edge']);
});

test('review binds configuration, source, policies, both assets, tests and tool manifests',()=>{
  const {target,approval,observation}=fixture();
  const check=patch=>release.checkRelease(target,approval,{...observation(),...patch},now);
  assert.equal(check({}),'pass');
  for(const patch of [{sourceAvailable:false},{assets:{es:hash(8)}},{tools:hash(2)},{privacy:hash(1)},
    {previous:target.candidate},{withdrawals:hash(1)},{admissions:hash(9)},{dependencies:{worker:hash(9)}},
    {tests:['export','export']},{probes:['other','home']},{isolated:false}])assert.equal(check(patch),'fail');
  assert.equal(check({schema:null}),'unknown');
  assert.equal(release.checkRelease(target,approval,null,now),'unknown');
  target.review.attempt='next';
  assert.equal(check({}),'fail');
});

test('schema and write history limit recovery even after a later quiet observation',()=>{
  const {state}=fixture('reader');
  const options=patch=>release.recoveryOptions([{...state,...patch},state]);
  assert.deepEqual(options({}),{image:true,snapshot:true});
  assert.equal(options({activated:true}).snapshot,false);
  assert.deepEqual(release.recoveryOptions([{...state,compatible:false}]),{image:false,snapshot:true});
  for(const patch of [{writes:true},{effects:'uncertain'},{retirement:'failed'},{policyPreserved:false}])
    assert.deepEqual(options(patch),{image:false,snapshot:false});
});

test('isolated task, drain, dependency and schema rechecks precede possible effects',async()=>{
  for(const problem of ['none','schema','dependency','source','retirement','lost','missing','unsuccessful','backup','writes','pin']){
    const {target,approval,observation,state}=fixture('reader');
    const g={target,approval,rows:[{newImage:target.candidate,oldImage:target.rollback}]}, calls=[];
    const run=()=>releaseGroup(g,{
      clock:()=>now,preflight:()=>calls.push('pilot'),drain:()=>calls.push('drain'),save:()=>{},
      recreate:()=>calls.push('activate'),gate:()=>calls.push('gate'),rollbackPins:()=>calls.push('rollback'),
      allowWrites:()=>{calls.push('writes');return problem==='lost'?undefined:'acknowledged';},
      observe:phase=>{
        calls.push(phase);
        if(phase==='drained'&&problem==='missing')return {completed:true,state,observation:null};
        if(phase==='drained'&&problem==='unsuccessful')return {completed:false,state,observation:observation()};
        if(phase==='drained'&&problem==='pin')g.rows[0].newImage=target.rollback;
        if(phase==='drained'&&problem==='backup')state.backup=state.rehearsed=hash(7);
        if(phase==='running'&&problem==='writes')state.writes=true;
        const facts={...observation(),running:target.candidate};
        if(phase==='tested'&&problem==='source')facts.sourceAvailable=false;
        if(phase==='drained'&&problem==='schema')facts.schema='v3';
        if(phase==='running'&&problem==='dependency')facts.dependencies.worker=hash(9);
        if(phase==='running'&&problem==='retirement')state.retirement='failed';
        return {completed:true,observation:facts,state:{...state,activated:calls.includes('activate'),compatible:false}};
      }
    });
    if(problem==='none') {
      await run();
      assert.deepEqual(calls,['pilot','tested','drain','drained','before-activation','activate','gate','running','before-writes','writes']);
    }else{
      await assert.rejects(run());
      assert.equal(calls.includes('rollback'),false);
      assert.equal(calls.includes('writes'),problem==='lost');
      assert.equal(calls.includes('activate'),!['schema','source','missing','unsuccessful','pin','backup'].includes(problem));
      if(problem==='lost'){
        assert.equal(g.effects,'uncertain');
        const count=calls.length;
        await assert.rejects(run(),/Fresh reviewed attempt/);
        assert.equal(calls.length,count);
      }
    }
  }
});

test('a reviewed portal needs independent edge scope and the exact localized pair',()=>{
  const {target,receipts}=fixture();
  target.review.tests=['home-en','home-es'];
  target.review.probes=['route-en','route-es'];
  target.review.languages={en:{test:'home-en',probe:'route-en'},es:{test:'home-es',probe:'route-es'}};
  const binding=release.binding(target);
  const rows=receipts.map(r=>({...r,binding,tests:['home-es','home-en'],probes:['route-es','route-en']}));
  const status=()=>release.assess(target,rows,now);
  assert.deepEqual(status().pending,[]);
  rows.find(r=>r.stage==='edge').probes=['route-en','route-en'];
  assert.deepEqual(status().pending,['edge']);
  assert.equal(status().stage,'rescanned');
  rows.find(r=>r.stage==='task').tests=['home-en','home-en'];
  assert.deepEqual(status().pending,['task']);
  assert.throws(()=>release.binding({...target,scopes:['task']}),/review plan/);
});

test('review cannot drift during receipt persistence or admit an unrelated service',async()=>{
  for(const problem of ['extra','missing','approval','row','clock','dispatch']){
    const {target,approval,state,observation}=fixture('reader');
    const group={target,approval,rows:[{newImage:target.candidate,oldImage:target.rollback}]};
    if(problem==='extra')group.rows.push({newImage:'sha256:'+hash(8),oldImage:target.rollback});
    if(problem==='missing')delete group.rows;
    let time=now;
    const calls=[];
    const run=()=>releaseGroup(group,{
      clock:()=>time,preflight:()=>{},drain:()=>{},gate:()=>{},rollbackPins:()=>calls.push('rollback'),
      save:()=>{
        if(group.status!=='applying')return;
        if(problem==='approval')group.approval.status='withdrawn';
        if(problem==='row')group.rows[0].newImage=target.rollback;
        if(problem==='clock')time=now+16000;
        if(problem==='dispatch'&&group.effects==='uncertain')time=now+16000;
      },
      recreate:()=>calls.push('activate'),
      observe:()=>({observation:{...observation(),running:target.candidate},completed:true,
        state:{...state,activated:calls.includes('activate')}}),
      allowWrites:()=>{calls.push('writes');return 'acknowledged';}
    });
    await assert.rejects(run(),undefined,problem);
    assert.deepEqual(calls,problem==='dispatch'?['activate']:[],problem);
  }
});

test('post-activation rollback requires a fresh observation of the running candidate and held writers',async()=>{
  for(const invalid of [{running:'another'}, {drained:false}, {activated:false}, {}]){
    const {target,approval,state,observation}=fixture('reader');
    const group={target,approval,rows:[{newImage:target.candidate,oldImage:target.rollback}]};
    const effects=[];
    await assert.rejects(releaseGroup(group,{
      clock:()=>now,preflight:()=>{},drain:()=>{},save:()=>{},allowWrites:()=>assert.fail(),
      recreate:()=>effects.push('activate'),gate:v=>{if(v==='new')throw Error('interrupted');},
      rollbackPins:()=>effects.push('pins'),
      observe:phase=>({completed:true,observation:{...observation(),running:invalid.running??target.candidate},
        state:{...state,activated:phase==='before-rollback',...(phase==='before-rollback'?invalid:{})}})
    }));
    assert.equal(group.rollback,Object.keys(invalid).length?'held':'verified');
    assert.deepEqual(effects,Object.keys(invalid).length?['activate']:['activate','pins','activate']);
  }
});

test('archived portal calls cannot fall back to unreviewed activation',async()=>{
  for(const row of [{service:'portal'},{name:'public-utility-portal-1'}]){
    const calls=[];
    await assert.rejects(releaseGroup({project:'public-utility',rows:[row]},{
      preflight:()=>calls.push('prepare'),save:()=>calls.push('save'),
      recreate:()=>calls.push('restart'),gate:()=>calls.push('health')
    }),/portal/i);
    assert.deepEqual(calls,[]);
  }
});

test('portal approval cannot relabel a single probe or task as both languages',()=>{
  const {target}=fixture();
  const languages={en:{test:'export',probe:'home'},es:{test:'denial',probe:'info'}};
  target.review.languages=languages;
  assert.doesNotThrow(()=>release.binding(target));
  for(const es of [{test:'export',probe:'info'},{test:'denial',probe:'home'},{test:'another',probe:'info'}]){
    target.review.languages={...languages,es};
    assert.throws(()=>release.binding(target));
  }
});

test('a late dependency change during persistence stops activation or writes',async()=>{
  for(const when of ['activation','writes']){
    const {target,approval,state,observation}=fixture('reader');
    const g={target,approval,rows:[{newImage:target.candidate,oldImage:target.rollback}]};
    let changed=false,active=false;
    const calls=[];
    await assert.rejects(releaseGroup(g,{
      clock:()=>now,preflight:()=>{},drain:()=>{},gate:()=>{},
      save:()=>{if(g.status==='applying'&&(when==='activation'||g.effects==='uncertain'))changed=true;},
      recreate:()=>{active=true;calls.push('activate');},
      observe:()=>({observation:{...observation(),running:target.candidate,
        dependencies:{worker:hash(changed?7:6)}},completed:true,state:{...state,activated:active}}),
      allowWrites:()=>{calls.push('writes');return 'acknowledged';}
    }));
    assert.deepEqual(calls,when==='activation'?[]:['activate']);
  }
});

test('a lost final receipt cannot initiate a legacy rollback or automatic retry',async()=>{
  const group={project:'fixture'},calls=[];
  const ops={preflight:()=>{},recreate:()=>calls.push('activate'),gate:()=>calls.push('gate'),
    rollbackPins:()=>calls.push('rollback'),save:()=>{if(group.status==='passed')throw Error('interrupted');}};
  await assert.rejects(releaseGroup(group,ops));
  assert.deepEqual(calls,['activate','gate']);
  assert.equal(group.rollback,'held');
  await assert.rejects(releaseGroup(group,ops));
  assert.deepEqual(calls,['activate','gate']);
});

function portalStep(f,phase,active){
  const {target,receipts,state,observation}=f;
  const prior={image:target.rollback,privacy:hash(4),admissions:hash(5),withdrawals:hash(3)};
  return {completed:true,state:{...state,activated:active},observation:{
    ...observation(),running:active?target.candidate:target.rollback,
    phase,observedAt:now,prior,
    receipts:receipts.filter(row=>['built','task'].includes(row.stage)),
    pages:[{lang:'en',test:'export',asset:hash(7),passed:true},
           {lang:'es',test:'denial',asset:hash(8),passed:true}]
  }};
}

test('a scoped portal can pass local activation while the public probe is still pending',async()=>{
  for(const drift of [false,true]){
    const f=fixture(),{target,receipts,approval}=f;
    const g={target,approval,project:'fixture',files:['one'],rows:[
      {service:'portal',newImage:target.candidate,oldImage:target.rollback}]};
    const effects=[];
    const run=releaseGroup(g,{
      clock:()=>now,preflight:()=>{},drain:()=>{},gate:()=>{},
      rollbackPins:()=>assert.fail(),save:()=>{if(drift)g.files[0]='two';},
      recreate:()=>effects.push('activate'),
      observe:phase=>portalStep(f,phase,effects.includes('activate')),
      allowWrites:()=>{effects.push('writes');return 'acknowledged';}
    });
    if(drift){await assert.rejects(run);assert.deepEqual(effects,[]);continue;}
    await run;
    assert.deepEqual(effects,['activate','writes']);
    assert.deepEqual(release.assess(target,receipts.filter(r=>r.stage!=='edge'),now).pending,['edge']);
  }
});

test('portal procedure requires actual localized results, stage evidence and current pins at each boundary',async()=>{
  for(const [when,mutate] of [
    ['tested',o=>o.receipts.pop()],
    ['tested',o=>o.receipts[1].tests=['export','export']],
    ['tested',o=>o.pages[1].lang='en'],
    ['tested',o=>o.pages[1].test='export'],
    ['tested',o=>o.pages[1].asset=hash(7)],
    ['drained',o=>o.running=hash(0)],
    ['before-activation',o=>o.phase='tested'],
    ['before-activation',o=>o.prior.withdrawals=hash(0)],
    ['before-activation',o=>o.observedAt--],
    ['before-activation',o=>o.sourceAvailable=false],
    ['running',o=>o.pages[1].passed=false],
    ['before-writes',o=>o.privacy=hash(0)]
  ]){
    const f=fixture(),{target,approval}=f,effects=[];
    const g={target,approval,rows:[{service:'portal',newImage:target.candidate,oldImage:target.rollback}]};
    await assert.rejects(releaseGroup(g,{
      clock:()=>now,preflight:()=>{},drain:()=>{},save:()=>{},gate:()=>{},
      recreate:()=>effects.push(g.rollback?'old':'new'),rollbackPins:()=>effects.push('restore'),
      observe:phase=>{
        const packet=portalStep(f,phase,effects.includes('new'));
        if(phase===when)mutate(packet.observation);
        return packet;
      },
      allowWrites:()=>{effects.push('write');return 'acknowledged';}
    }),undefined,when);
    assert.deepEqual(effects,when==='running'?['new','restore','old']:when==='before-writes'?['new']:[],when);
  }
});

test('portal procedure checks for missing operations before starting an attempt',async()=>{
  for(const missing of ['gate','recreate','save','rollbackPins']){
    const f=fixture(),{target,approval}=f,calls=[];
    const row={service:'portal',oldImage:target.rollback,newImage:target.candidate};
    const ops={clock:()=>now,preflight:()=>calls.push('prepare'),drain:()=>{},save:()=>{},
      recreate:()=>calls.push('switch'),gate:()=>{},rollbackPins:()=>{},allowWrites:()=>{},
      observe:phase=>portalStep(f,phase,calls.includes('switch'))};
    delete ops[missing];
    await assert.rejects(releaseGroup({target,approval,rows:[row]},ops));
    assert.deepEqual(calls,[],missing);
  }
});

test('expired authorization cannot start even the release preflight',async()=>{
  const {target,approval}=fixture(),calls=[];
  approval.expires=at(0);
  await assert.rejects(releaseGroup({target,approval,rows:[{service:'portal',oldImage:target.rollback,newImage:target.candidate}]},{
    clock:()=>now,preflight:()=>calls.push('prepare'),observe:()=>{},allowWrites:()=>{},drain:()=>{},
    save:()=>{},gate:()=>{},recreate:()=>{},rollbackPins:()=>{}
  }));
  assert.deepEqual(calls,[]);
});
