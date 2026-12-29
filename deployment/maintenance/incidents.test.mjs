// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduledCoverage,localKumaIssues,offsiteKumaIssues,monitorWindow,alertState,recordDelivery,requiredJobs,jobObservation,jobHealthy,expiryHealthy} from './report-health.mjs';

test('new urgent incident, SMTP retry, cooldown and individual recovery through restarts',()=>{
 const now=Date.UTC(2026,11,23);
 let previous={},mail=[];
 function tick(minute,issues,fail=false){
  const at=now+minute*60000,observation=alertState(JSON.parse(JSON.stringify(previous)),issues,at);
  previous={...previous,...observation};
  previous=recordDelivery(previous,observation,(active,cleared)=>{
   if(fail)throw Error('offline');
   mail.push({minute,active,cleared});
  },at);
 }
 const disk='Application disk has 17 GiB free',backup='Off-host application backup overdue';
 tick(-5,[disk]);tick(0,[disk]);tick(65,[disk,backup]);tick(70,[disk,backup]);
 assert.deepEqual(mail.map(x=>x.minute),[0,70]);
 tick(75,[backup]);tick(80,[backup]);tick(125,[backup]);
 assert.equal(mail.length,2);
 assert.throws(()=>tick(130,[backup],true),/offline/);
 tick(135,[backup]);
 assert.deepEqual(mail[2].cleared,[disk]);
 tick(140,[backup,'Application disk has 14 GiB free']);tick(145,[backup,disk]);
 tick(195,[backup,disk]);tick(196,[backup,disk]);tick(915,[backup,disk]);
 assert.deepEqual(mail.map(x=>x.minute),[0,70,135,195,915]);
});
test('retention has an independent active timer, successful run and complete class evidence',()=>{
 assert.ok(requiredJobs.includes('retention'));
 const now=Date.UTC(2026,11,23),date=new Date(now).toISOString();
 const timer={LoadState:'loaded',UnitFileState:'enabled',ActiveState:'active',LastTriggerUSec:date};
 const service={LoadState:'loaded',ActiveState:'inactive',Result:'success',ExecMainStartTimestamp:date,ExecMainExitTimestamp:date};
 assert.ok(jobHealthy('retention',timer,service,now));
 const ok=jobObservation('retention',timer,service,{},now);
 assert.equal(ok.lastSuccess,now);
 const next=new Date(now+60000).toISOString();
 const missed=jobObservation('retention',{...timer,LastTriggerUSec:next},service,ok,now+60000);
 assert.equal(missed.healthy,false);
 const failed=jobObservation('retention',timer,{...service,ExecMainStartTimestamp:next,Result:'exit-code'},missed,now+60000);
 const recovered=jobObservation('retention',{...timer,LastTriggerUSec:next},
   {...service,ExecMainStartTimestamp:next,ExecMainExitTimestamp:next},failed,now+120000);
 assert.equal(recovered.lastUnverifiedAt,now+60000);
 assert.equal(recovered.lastSuccess,now+60000);
 assert.equal(failed.attempt,now+60000);assert.equal(failed.lastSuccess,now);
 assert.equal(jobObservation('retention',null,null,failed,now+60000).lastSuccess,now);
 for(const patch of [{UnitFileState:'disabled'},{ActiveState:'failed'},{LoadState:'not-found'},{LastTriggerUSec:''}]){
  assert.ok(!jobHealthy('retention',{...timer,...patch},service,now));
 }
 for(const patch of [{Result:'failed'},{ExecMainStartTimestamp:''},{ExecMainExitTimestamp:''}]){
  assert.ok(!jobHealthy('retention',timer,{...service,...patch},now));
 }
 assert.ok(!jobHealthy('retention',timer,service,now+37*3600000));
 const result=[{id:'one',held:0,blocked:false}],record={status:'passed',start:date,date,policy:'v',result};
 assert.ok(expiryHealthy(record,['one'],'v',now));
 for(const patch of [{id:'two'},{blocked:true},{held:1}]){
  assert.ok(!expiryHealthy({...record,result:[{...result[0],...patch}]},['one'],'v',now));
 }
});


test('local and independent samples have bounded clock skew and distinct freshness',()=>{
 const now=Date.UTC(2026,1,1);
 const monitors=[{id:1,name:'Utilibre · Home'}],page={publicGroupList:[{monitorList:monitors}]};
 const targets=[{name:'Home',interval:120}];
 for(const [delta,local,remote] of [[86400000,1,1],[300001,1,1],[300000,0,0],[-400000,0,1],[-1200001,1,1],[null,1,1]]){
  const time=delta==null?undefined:new Date(now+delta).toISOString().replace('T',' ').slice(0,-1);
  const health={heartbeatList:{1:[{time,status:1}]}};
  assert.equal(localKumaIssues(monitors,health,now).length,local);
  assert.equal(offsiteKumaIssues(page,health,targets,now).length,remote);
  assert.match(offsiteKumaIssues(page,health,[{name:'Reader',interval:120}],now)[0],/Reader/);
 }
});

test('a later successful check preserves the scheduled failure, missed slot and unconfirmed delivery',()=>{
 const plan={start:0,interval:1000,identity:'reader-v2',ttl:{heartbeat:100,output:500,lastSuccess:600},backlogLimit:300};
 const rows=[100,1100,2100,3100].map(at=>({at,identity:plan.identity,event:'schedule',status:'passed'}));
 const current={identity:'reader-v2',latest:'complete',ok:true,delivery:'none_required',
   heartbeat:3999,output:3800,lastSuccess:3800,backlogAge:0};
 const check=patch=>monitorWindow(plan,rows,{...current,...patch},4000);
 assert.equal(check().status,'pass');
 for(const change of [{heartbeat:4001},{output:1000},{backlogAge:301},{identity:'reader-v3'}])
   assert.equal(check(change).status,'fail');
 for(const change of [{delivery:'accepted'},{lastSuccess:null},{output:null}])
   assert.equal(check(change).status,'unknown');
 rows[2].event='manual';
 assert.equal(check().status,'unknown');
 rows[1].status='failed';
 const recovered=check({delivery:'accepted'});
 assert.deepEqual(recovered.samples,['pass','fail','missing','pass']);
 assert.deepEqual(recovered.gaps,[2000]);
 assert.equal(recovered.current,true);
 assert.equal(recovered.status,'fail');
 assert.equal(recovered.humanAcknowledged,null);
});

test('a later manual diagnostic and notification drill cannot fill a scheduled slot',()=>{
 const now=Date.UTC(2026,0,1,1,37);
 const runs=[85,70,55,40,25,10].map(m=>({event:'schedule',run_attempt:1,status:'completed',conclusion:'success',
   updated_at:new Date(now-m*60000).toISOString()}));
 assert.equal(scheduledCoverage(runs,now).worst,'passed');
 runs[0].conclusion='failure';
 runs[1].event='workflow_dispatch';
 runs[2].display_title='Synthetic alert drill';
 const report=scheduledCoverage(runs,now);
 assert.deepEqual(report.samples,['fail','missing','missing','pass','pass','pass']);
 assert.equal(report.gaps.length,2);
 assert.equal(report.worst,'failed');
 assert.equal(scheduledCoverage([],now).worst,'unknown');
});

test('a later page cannot erase failed scheduled slots or substitute a diagnostic for a gap',()=>{
 const minute=60000, now=Date.UTC(2026,0,1,1,37);
 const runs=[85,70,55,40,25,10].map(m=>({event:'schedule',run_attempt:1,status:'completed',conclusion:'success',
   updated_at:new Date(now-m*minute).toISOString()}));
 const first=structuredClone(runs);
 first[1].conclusion='failure';
 first[2].event='workflow_dispatch';
 const failed=scheduledCoverage(first,now);
 const recovered=scheduledCoverage(runs,now,failed);
 const truncated=scheduledCoverage(runs.filter((_,i)=>i!==1),now,failed);
 assert.equal(truncated.samples[1],'fail');
 assert.deepEqual(truncated.gaps,[failed.start+30*minute]);
 assert.equal(recovered.worst,'failed');
 assert.equal(recovered.samples[1],'fail');
 assert.deepEqual(recovered.gaps,[failed.start+30*minute]);
 const moved=scheduledCoverage(runs,now+15*minute,recovered);
 assert.equal(moved.samples[0],'fail');
 assert.deepEqual(moved.gaps,[failed.start+30*minute,now]);
 const unavailable=scheduledCoverage(null,now+15*minute,moved);
 assert.equal(unavailable.observed,false);
 assert.equal(unavailable.worst,'failed');
 const expired=scheduledCoverage([],now+120*minute,moved);
 assert.equal(expired.worst,'unknown');
 assert.equal(expired.lastFailedSlot,failed.start+15*minute);
});

test('a failed history read cannot invent six missed jobs or erase a real gap',()=>{
 const now=Date.UTC(2026,0,1,1,37),minute=60000;
 const history=[85,70,55,40,25,10].map(m=>({event:'schedule',run_attempt:1,status:'completed',conclusion:'success',
  updated_at:new Date(now-m*minute).toISOString()}));
 const full=scheduledCoverage(history,now);
 const offline=scheduledCoverage(null,now,full);
 assert.equal(offline.observed,false);
 assert.deepEqual(offline.gaps,[]);
 assert.equal(offline.worst,'unknown');
 assert(!offline.samples.includes('pass'));
 assert.equal(scheduledCoverage(history,now,offline).worst,'passed');
 const legacy={...offline,samples:Array(6).fill('missing'),gaps:history.map((_,i)=>offline.start+i*15*minute)};
 delete legacy.lastGapSlot;
 assert.equal(scheduledCoverage(history,now,legacy).worst,'passed');
 const missed=scheduledCoverage(history.slice(0,-1),now);
 assert.equal(missed.lastGapSlot,now-15*minute);
 const unavailable=scheduledCoverage(null,now+15*minute,JSON.parse(JSON.stringify(missed)));
 assert.deepEqual(unavailable.gaps,[now-15*minute]);
 const rechecked=scheduledCoverage(history,now+15*minute,unavailable);
 assert.deepEqual(rechecked.gaps,[now-15*minute,now]);
 assert.equal(rechecked.lastGapSlot,now);
 const later=scheduledCoverage(history.map(r=>({...r,updated_at:new Date(Date.parse(r.updated_at)+120*minute).toISOString()})),
  now+120*minute,rechecked);
 assert.equal(later.worst,'passed');
 assert.equal(later.lastGapSlot,now);
 assert.equal(scheduledCoverage(history,now,{...missed,lastGapSlot:now+minute,gaps:null,samples:full.samples}).lastGapSlot,null);
});

test('a previous native job completing across a later scheduled trigger leaves that trigger unverified',()=>{
 const now=Date.UTC(2026,11,23),at=n=>new Date(now+n).toISOString();
 const timer={LoadState:'loaded',UnitFileState:'enabled',ActiveState:'active',LastTriggerUSec:at(-1000)};
 const service={LoadState:'loaded',ActiveState:'inactive',Result:'success',
    ExecMainStartTimestamp:at(-2000),ExecMainExitTimestamp:at(0)};
 for(const active of ['inactive','activating']){
  const state=jobObservation('backup',timer,{...service,ActiveState:active},{lastSuccess:now-60000},now);
  assert.equal(state.healthy,false);
  assert.equal(state.lastSuccess,now-60000);
 }
});

test('missing or invalid clocks cannot turn an observation green',()=>{
 const monitors=[{id:2,name:'Utilibre · Example'}],heartbeatList={2:[{time:'2026-03-01 09:00:00',status:1}]};
 assert.ok(localKumaIssues(monitors,{heartbeatList},NaN).length);
 assert.ok(offsiteKumaIssues({publicGroupList:[{monitorList:monitors}]},{heartbeatList},[{name:'Example',interval:120}],NaN).length);
 assert.throws(()=>scheduledCoverage([],NaN));
});

test('a rerun of an old scheduled check cannot take the place of an autonomous completion',async()=>{
 const {externalIssues}=await import('./report-health.mjs');
 const now=Date.UTC(2026,0,1,1,37),stamp=mins=>new Date(now-mins*60000).toISOString();
 const base={event:'schedule',status:'completed',conclusion:'success',updated_at:stamp(5)};
 const alerts=rows=>externalIssues({state:'active'},{workflow_runs:rows},now);
 for(const run_attempt of [2,0,'1',undefined]){
  const row={...base,run_attempt};
  assert(alerts([row]).some(i=>i.includes('no recent scheduled completion')));
  assert.equal(scheduledCoverage([row],now).samples.at(-1),'missing');
 }
 const real={...base,run_attempt:1,updated_at:stamp(10)};
 assert.deepEqual(alerts([real]),[]);
 assert.equal(scheduledCoverage([real],now).samples.at(-1),'pass');
 assert(alerts([{...base,run_attempt:2},{...real,conclusion:'failure'}]).some(i=>i.includes('scheduled monitoring failed')));
});

test('manual traffic cannot crowd the scheduled page out of interval evidence',async()=>{
 const {externalObservation}=await import('./report-health.mjs');
 const now=Date.UTC(2026,0,1,1,37);
 const run=m=>({event:'schedule',run_attempt:1,status:'completed',conclusion:'success',updated_at:new Date(now-m*60000).toISOString()});
 const manual=Array.from({length:10},(_,i)=>({...run(i),event:'workflow_dispatch'}));
 const scheduled=[10,25,40,55,70,85].map(run);
 const read=rows=>externalObservation({state:'active'},{workflow_runs:manual},{workflow_runs:rows},now);
 assert.equal(read(scheduled).coverage.worst,'passed');
 assert.deepEqual(read(scheduled).issues,[]);
 const failed=scheduled.map((r,i)=>i===1?{...r,conclusion:'failure'}:r);
 assert.equal(read(failed).coverage.worst,'failed');
 assert.throws(()=>read(null));
});

test('a failed diagnostic page cannot discard independent scheduled results',async()=>{
 const {collectExternalObservation}=await import('./report-health.mjs');
 const now=Date.UTC(2026,0,1,1,37);
 const failed={event:'schedule',run_attempt:1,status:'completed',conclusion:'failure',updated_at:new Date(now-60000).toISOString()};
 const unavailable=()=>{throw Error('private response')};
 const readers={workflow:()=>({state:'active'}),recent:unavailable,scheduled:()=>({workflow_runs:[failed]})};
 const partial=collectExternalObservation(readers,()=>now);
 assert.equal(partial.coverage.worst,'failed');
 assert.equal(partial.coverage.gaps.length,5);
 assert(partial.issues.some(issue=>issue.includes('scheduled monitoring failed')));
 assert(partial.issues.some(issue=>issue.includes('Cannot verify')));
 assert(!JSON.stringify(partial).includes('private response'));
 const quiet=collectExternalObservation({...readers,scheduled:()=>({workflow_runs:[]})},()=>now);
 assert(quiet.issues.some(issue=>issue.includes('no recent scheduled completion')));
 assert(!quiet.issues.some(issue=>issue.includes('no recent completed run')));
 const lost=collectExternalObservation({...readers,scheduled:unavailable},()=>now,partial.coverage);
 assert.equal(lost.coverage.observed,false);
 assert.equal(lost.coverage.worst,'failed');
 assert.deepEqual(lost.coverage.gaps,partial.coverage.gaps);
 assert.deepEqual(lost.issues,['Cannot verify independent external monitoring schedule/results']);
});
