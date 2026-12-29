// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import {exerciseRecovery, reconcileChanges} from './recovery-exercise.mjs';

const late={id:'one',subject:'reader',meaning:'tag article',kind:'acknowledged'};
const witness={independent:true,complete:true,set:'edition',point:940,through:1000,changes:[late],
  exclusions:{deleted:['removed'],revoked:['old-link'],expired:['short-share']}};
const plan={set:'edition',identity:'accounts',software:'reader-v1',configuration:'closed',
  reader:'reader',other:'second',saved:{feed:'fruit',article:'pear',tag:'saved'},withdrawn:['grist'],
  witness,point:940,loss:1000,maxAge:60,maxElapsed:900};
const effect={id:'one',subject:'reader',meaning:'tag article',commit:'first',confirmed:true};
function exercise(patch={},expected=plan){
  const accounts=new Map([['reader',[{feed:'fruit',article:'pear',tag:'saved'}]],
    ['second',[{feed:'plants',article:'ivy',tag:'later'}]]]);
  const read=(who,article)=>accounts.get(who).find(row=>row.article===article);
  return exerciseRecovery(expected,{
    isolated:true,effectsHeld:true,software:'reader-v1',configuration:'closed',clockVerified:true,
    backupVerified:true,independentKeys:true,set:'edition',identity:'accounts',oldSessionDenied:true,
    exclusionsChecked:{deleted:['removed'],revoked:['old-link'],expired:['short-share']},
    revokedGrants:[],withdrawn:['grist'],deletedVisible:[],expiredVisible:[],writersClosed:true,
    privateBinStore:'temporary',pastes:[],newsletter:'held',reader:'reader',other:'second',
    exported:read('reader','pear'),otherPopulated:!!read('second','ivy'),otherDenied:!read('second','pear'),
    badControlRejected:!read('reader','ivy'),observations:[effect],usableAt:1300,reconciledAt:1900,
    cleanup:true,messagesSent:0,finished:true,...patch
  },2000);
}

test('rehearsal separates age, usable export, reconciliation and teardown',()=>{
  const ok=exercise();
  assert.equal(ok.status,'pass');
  assert.deepEqual(ok.completed,['isolation','identity','temporary storage','export','history','disposal']);
  assert.deepEqual([ok.dataAge,ok.usableAfter,ok.reconciledAfter],[60,300,900]);
  assert.equal(exercise({cleanup:false}).status,'fail');
  assert.equal(exercise({finished:false}).status,'fail');
  assert.equal(exercise({reconciledAt:1200}).status,'fail');
  assert.equal(exercise({reconciledAt:1901}).status,'fail');
  assert.equal(exercise({},{...plan,maxAge:null}).status,'unknown');
  assert.equal(exercise({reconciledAt:null}).reconciledAfter,null);
  for(const patch of [{set:'another'},{independentKeys:false},{effectsHeld:false},{isolated:false},
    {configuration:'stale'},{backupVerified:false}])assert.deepEqual(exercise(patch).completed,[]);
});

test('missing history, grants, deleted data and temporary fallback stop before export',()=>{
  for(const patch of [{privateBinStore:null},{privateBinStore:'durable'},{pastes:['old']},
    {newsletter:'restored'},{deletedVisible:['old']},{expiredVisible:['old']},{withdrawn:[]},
    {oldSessionDenied:false},{revokedGrants:['old']},{writersClosed:false}]){
    const r=exercise(patch);
    assert.equal(r.status,patch.privateBinStore===null?'unknown':'fail');
    assert.equal(r.usableAfter,null);
  }
  for(const patch of [{otherPopulated:false},{otherDenied:false},{badControlRejected:false},
    {exported:{feed:'fruit',article:'pear',tag:'changed'}}])assert.equal(exercise(patch).status,'fail');
  assert.equal(exercise({},{...plan,witness:null}).status,'unknown');
  assert.equal(exercise({},{...plan,witness:{...witness,through:999}}).status,'fail');
  assert.equal(exercise({},{...plan,witness:{...witness,complete:false}}).status,'unknown');
});

test('interruption never credits a missing reply or repeats an acknowledged change',()=>{
  assert.equal(exercise({observations:[{...effect,confirmed:null}]}).status,'unknown');
  assert.equal(exercise({observations:[]}).changes.outstanding,1);
  assert.equal(exercise({observations:[effect,{...effect}]}).changes.accounted,1);
  for(const delta of [{meaning:'remove tag'},{subject:'second'},{commit:'second'}])
    assert.equal(exercise({observations:[effect,{...effect,...delta}]}).status,'fail');
  const offline={...late,subject:'second',kind:'offline'};
  const both={...witness,changes:[late,late,offline]};
  assert.equal(reconcileChanges(both,[effect]).status,'fail');
  assert.equal(reconcileChanges(both,[effect,{...effect,subject:'second'}]).status,'fail');
  const result=reconcileChanges(both,[effect,effect,{...effect,subject:'second',commit:'second'}]);
  assert.deepEqual(result,{status:'pass',accounted:2,acknowledged:1,offline:1,outstanding:0});
  assert.equal(reconcileChanges({...both,changes:[late,{...late,meaning:'different'}]},[]).status,'fail');
});

test('recovery requires the scoped witness before export, even when both sets look empty',()=>{
  for(const changes of [null,[],[{...late,subject:'unrelated'}],[{...late,kind:'offline'}]]){
    const observations=Array.isArray(changes)&&changes.length?[{...effect,subject:changes[0].subject}]:[];
    const r=exercise({observations},{...plan,witness:{...witness,changes}});
    assert.notEqual(r.status,'pass');
    assert.equal(r.usableAfter,null);
  }
  assert.equal(exercise({finished:null}).status,'unknown');
  assert.equal(exercise({messagesSent:null}).status,'unknown');
  assert.equal(exercise({observations:[{...effect,confirmed:null},effect]}).status,'unknown');
});

test('a later or earlier ambiguous reply cannot hide a contradictory confirmed change',()=>{
  const uncertain={...effect,confirmed:null},changed={...effect,meaning:'different'};
  for(const observations of [[uncertain,changed],[changed,uncertain]]){
    assert.equal(reconcileChanges(witness,observations).status,'fail');
  }
  assert.equal(exercise({observations:[{...effect,subject:'reader',kind:'offline'}]}).status,'fail');
});

test('a repeated acknowledgement yields one saved change, no messages and no restored share',()=>{
  const simulate=(rows,history)=>{
    const seen=new Set(),messages=[],changes=[];
    const saved={...plan.saved,tag:'unread'};
    const shares=new Set(['old']);
    for(const expired of history)shares.delete(expired);
    for(const row of rows){
      const key=JSON.stringify([row.subject,row.id]);
      if(seen.has(key))continue;
      seen.add(key);
      saved.tag='saved';
      changes.push({...row,commit:'apply-'+changes.length,confirmed:true});
    }
    return {result:exercise({exported:saved,expiredVisible:[...shares],observations:changes,
       messagesSent:messages.length}),effects:changes.length};
  };
  const clean=simulate([late,late],['old']);
  assert.equal(clean.result.status,'pass');
  assert.equal(clean.effects,1);
  assert.equal(simulate([late],[]).result.status,'fail');
  assert.equal(exercise({messagesSent:1}).status,'fail');
});

test('empty result sets cannot stand in for deletion, expiry or revocation history',()=>{
  for(const key of ['deleted','expired','revoked']){
    const exclusions={...witness.exclusions,[key]:null};
    const missing=exercise({},{...plan,witness:{...witness,exclusions}});
    assert.equal(missing.status,'unknown');
    assert.equal(missing.usableAfter,null);
    const wrong=exercise({exclusionsChecked:{...witness.exclusions,[key]:['another']}});
    assert.equal(wrong.status,'fail');
    assert.equal(wrong.usableAfter,null);
  }
  const conflict={...late,meaning:'a different change'};
  assert.equal(exercise({},{...plan,witness:{...witness,changes:[late,conflict]}}).usableAfter,null);
});

test('a resumed exercise must observe the original effect on the same target after interruption',()=>{
  const checkpoint={set:'edition',target:'isolated',point:940,through:1000,observations:[effect]};
  const resumed={...plan,resuming:true,checkpoint};
  const again={target:'isolated',observations:[effect,{...effect}]};
  assert.equal(exercise(again,{...resumed,checkpoint:undefined}).status,'unknown');
  const verified=exercise(again,resumed);
  assert.equal(verified.status,'pass');
  assert.equal(verified.changes.accounted,1);
  assert.equal(exercise({...again,target:'replacement'},resumed).status,'fail');
  assert.equal(exercise({...again,observations:[{...effect,commit:'other'}]},resumed).status,'fail');
  assert.equal(exercise({...again,observations:[]},resumed).status,'fail');
  assert.equal(exercise({...again,observations:null},resumed).status,'unknown');
  assert.equal(exercise(again,{...resumed,checkpoint:{...checkpoint,through:999}}).status,'fail');
  const uncertain={...checkpoint,observations:[{...effect,confirmed:null}]};
  assert.equal(exercise(again,{...resumed,checkpoint:uncertain}).status,'unknown');
});

test('partial recovery keeps separate obligations and records no new side effects',()=>{
  const other={...late,id:'two',subject:'second',kind:'offline'};
  const partial={...plan,witness:{...witness,changes:[late,other]}};
  const interrupted=exercise({finished:false,observations:[effect]},partial);
  assert.equal(interrupted.changes.outstanding,1);
  assert.equal(interrupted.reconciledAfter,null);
  assert.equal(interrupted.completed.includes('disposal'),false);
  const resumed={...partial,checkpoint:{set:'edition',target:'clean',point:940,through:1000,observations:[effect]}};
  const rows=[effect,{...other,commit:'next',confirmed:true}];
  const result=exercise({target:'clean',observations:rows},resumed);
  assert.equal(result.status,'pass');
  assert.equal(result.changes.offline,1);
  assert.equal(result.changes.outstanding,0);
  assert.equal(exercise({target:'clean',observations:rows,messagesSent:1},resumed).status,'fail');
});
