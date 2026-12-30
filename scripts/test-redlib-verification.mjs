// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import * as update from './redlib-maintain.mjs';

const names=['tests::archive','gql::tests::url','gql_feed::tests::list',
  'settings::redirect_tests::permits_only_local_absolute_paths','utils::tests::test_format_url'];
const counts=[1,1,1,1,1];
function log(){
  return names.map((name,i)=>[
    'BEGIN LIST '+i,name+': test','1 test, 0 benchmarks',
    'BEGIN RUN '+i,'running 1 test','test '+name+' ... ok',
    'test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s'
  ].join('\n')).join('\n')+'\n';
}
test('Redlib rejects equal totals with a substituted, repeated, skipped or missing case',()=>{
  const text=log();
  assert.deepEqual(update.verifySuites(text,counts),names.map(n=>[n]));
  for(const changed of [
    text.replace('test '+names[1],'test gql::tests::other'),
    text.replace('test '+names[1],'test '+names[0]),
    text.replace('0 ignored','1 ignored'),text.replace(' ... ok',' ... ignored'),
    text.replace('BEGIN RUN 2','BEGIN RUN 1'),
    text.replace(names[0]+': test',''),text+text,
    text.replaceAll(names[3],'another::other')
  ])assert.throws(()=>update.verifySuites(changed,counts));
  const two=text.replace(names[1]+': test',names[1]+': test\ngql::tests::two: test')
    .replace('BEGIN RUN 1\nrunning 1 test','BEGIN RUN 1\nrunning 2 tests')
    .replace('test '+names[1]+' ... ok\ntest result: ok. 1','test '+names[1]+' ... ok\ntest '+names[1]+' ... ok\ntest result: ok. 2');
  assert.throws(()=>update.verifySuites(two,[1,2,1,1,1]));
});
test('browsing requires a fresh complete native result including both threads',()=>{
  const now=Date.UTC(2026,1,1);
  const report={checkedAt:new Date(now).toISOString(),passed:true,requests:8,results:{
    settingsAndRevision:true,externalSettingsRedirectRejected:true,
    originalThread:{firstPage:1,nextPage:1,newIds:1,sortPreserved:true,focusedComment:true},
    listing:{status:200,discussionLinks:1},secondThreadComments:1}};
  assert.equal(update.checkedBrowsing(report,now,now),report);
  for(const failure of [{failureReason:'invalid-link'},{httpStatus:404}])
    assert.throws(()=>update.checkedBrowsing({...report,...failure},now,now));
  for(const requests of [1,5,7,9,10])assert.throws(()=>update.checkedBrowsing({...report,requests},now,now));
  const media={...report,requests:9,results:{...report.results,proxiedImage:{bytes:256,type:'image/png'}}};
  assert.equal(update.checkedBrowsing(media,now,now),media);
  for(const bad of [{requests:8},{results:{...media.results,proxiedImage:{bytes:0,type:'image/png'}}},
    {results:{...media.results,proxiedImage:{bytes:25,type:'text/html'}}}])
    assert.throws(()=>update.checkedBrowsing({...media,...bad},now,now));
  for(const delta of [-1,1])assert.throws(()=>update.checkedBrowsing({...report,checkedAt:new Date(now+delta).toISOString()},now,now));
  for(const bad of [{passed:false},{requests:0},{requests:11},{upstreamStatus:403},
    {results:{...report.results,secondThreadComments:0}},{results:{...report.results,listing:null}},
    {results:{...report.results,originalThread:{...report.results.originalThread,newIds:0}}}])
    assert.throws(()=>update.checkedBrowsing({...report,...bad},now,now));
});

test('approval drift after a journal write stops the candidate before its next effect',async()=>{
  for(const at of [1,2]){
    let saves=0;
    const actions=[];
    const result=update.activate({group:{status:'prepared'}},{
      validate:()=>{if(saves===at)throw Error('approval changed');},save:()=>{saves++;},
      pin:v=>actions.push('pin '+v),recreate:()=>actions.push('activate'),gate:()=>{}
    });
    await assert.rejects(result);
    assert.deepEqual(actions,at===1?[]:['pin new']);
  }
});

test('an uncertain final Redlib receipt never authorizes an automatic rollback',async()=>{
  const group={status:'prepared'},actions=[];
  const ops={validate:()=>{},save:()=>{if(group.status==='passed')throw Error('lost');},
    pin:v=>actions.push(v),recreate:()=>actions.push('activate'),gate:()=>{}};
  await assert.rejects(update.activate({group},ops));
  assert.deepEqual(actions,['new','activate']);
  assert.equal(group.rollback,'held');
  assert.throws(()=>update.recoveryDirection(group));
  assert.equal(update.recoveryDirection({status:'passed'},'new'),'verify-new');
  assert.equal(update.recoveryDirection({status:'prepared'},'old'),'restore-old');
  assert.equal(update.recoveryDirection({status:'applying'},'old'),'restore-old');
  assert.throws(()=>update.recoveryDirection({status:'applying'},'new'));
  assert.throws(()=>update.recoveryDirection({status:'prepared'},'new'));
  assert.throws(()=>update.recoveryDirection({status:'passed'},'old'));
});

test('Redlib proof binds the complete policy, source, ordered suites, images and scan age',()=>{
  const now=Date.UTC(2026,1,1);
  const digest=x=>update.sha(JSON.stringify(x));
  const recipe={runtime:{reference:'old',imageId:'base'},candidate:{reference:'new',imageId:'tested'}};
  const policy={sourceOffer:{sha256:digest('contents')},recipeSha256:digest(recipe),
    security:{maxDatabaseAgeHours:48},testCounts:counts};
  const stage={policySha256:digest(policy),passed:true,at:new Date(now).toISOString(),
    recipeSha256:digest(recipe),imageId:'tested',tests:counts,cases:update.verifySuites(log(),counts),
    security:{databaseUpdatedAt:new Date(now-3600000).toISOString()}};
  const j={stageSha256:digest(stage),group:{rows:[{oldImage:'base',newImage:'tested',oldRef:'old',newRef:'new'}]}};
  const good=[j,stage,recipe,policy,policy.sourceOffer.sha256,now];
  assert.doesNotThrow(()=>update.checkPromotion(...good));
  const pinned=structuredClone(good);
  Object.assign(pinned[3].security,{inventorySha256:digest('packages'),scannerSha256:digest('scanner')});
  pinned[1].policySha256=digest(pinned[3]);
  Object.assign(pinned[1].security,pinned[3].security);
  pinned[0].stageSha256=digest(pinned[1]);
  assert.doesNotThrow(()=>update.checkPromotion(...pinned));
  for(const key of ['inventorySha256','scannerSha256']){
    const changed=structuredClone(pinned);
    changed[1].security[key]=digest('substituted');
    changed[0].stageSha256=digest(changed[1]);
    assert.throws(()=>update.checkPromotion(...changed),/Staged/);
  }
  for(const mutate of [
    a=>a[0].group.rows[0].newImage='other',a=>a[0].group.rows[0].oldRef='other',
    a=>a[1].cases[0]=['tests::other'],a=>a[3].security.maxDatabaseAgeHours=49,
    a=>a[4]=digest('different'),a=>a[5]--,a=>a[5]+=48*3600000
  ]){
    const changed=structuredClone(good);mutate(changed);
    assert.throws(()=>update.checkPromotion(...changed));
  }
});

test('Redlib rejects an updated image alone as proof that browsing works',()=>{
  const now=Date.UTC(2026,1,1);
  const report={mode:'--apply',status:'updated',completedAt:new Date(now).toISOString()};
  assert.equal(update.browsingStatus(report),'unknown');
  report.browsing={passed:true,requests:8};
  assert.equal(update.browsingStatus(report),'operational');
  assert.equal(update.browsingStatus({...report,status:'failed'}),'unknown');
  assert.equal(update.browsingStatus({...report,status:'failed',upstreamStatus:403}),'unavailable');
  assert.equal(update.browsingStatus({...report,mode:'--stage'}),'unknown');
});
