// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {alertState,recordDelivery,requiredJobs,jobObservation,jobHealthy,expiryHealthy} from './report-health.mjs';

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
