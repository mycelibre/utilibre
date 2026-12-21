// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {busyboxQueue,packages,profile,versions} from './busybox-queue.mjs';
import {checkPair,consumers,replay} from './busybox-replay.mjs';
import {queueContext} from '../report-health.mjs';
import {checkSize,deltaSummary} from './busybox-assess.mjs';
import {findingKey} from '../build-queue.mjs';

const image='sha256:'+'1'.repeat(64),candidate='sha256:'+'2'.repeat(64);
const names=['utilibre-a','utilibre-b'],prior='1.37.0-r32',version=versions['3.24'];
const date='2026-12-21T02:00:00Z',now=Date.parse(date);
test('container removal retries a complete snapshot once and never accepts incomplete rows',()=>{
 const first='a'.repeat(64),second='b'.repeat(64);
 let calls=0;
 const transient=cmd=>{
  calls++;
  if(cmd==='ps')return calls===1?first+'\n'+second:second;
  if(calls===2)throw Error('local-docker-check-failed');
  return second+' '+image+' /fixture';
 };
 assert.deepEqual(consumers(transient).get(image),['fixture']);
 assert.equal(calls,4);
 calls=0;
 assert.throws(()=>consumers(cmd=>{
  if(cmd==='ps')return first;
  calls++;throw Error('local-docker-check-failed');
 }),/local-docker-check-failed/);
 assert.equal(calls,2);
 for(const row of [first+' '+image+' /a',second+' '+image+' /b\n'+first+' '+image+' /a','invalid']){
  assert.throws(()=>consumers(cmd=>cmd==='ps'?first+'\n'+second:row),/invalid-container-list/);
 }
});
test('bound Docker image size separately from the scanner archive limit',()=>{
 checkSize(1321749415,'image');
 checkSize(369487360,'archive');
 checkSize(1024**3,'archive');
 for(const [size,kind] of [[1024**3+1,'archive'],[2*1024**3+1,'image'],[1,'unknown'],
  [0,'image'],[-1,'archive'],[1.1,'archive'],[NaN,'image'],[Infinity,'image']]){
  assert.throws(()=>checkSize(size,kind),/unsupported size/);
 }
});
test('a moving tag is rejected before any Docker or scanner invocation',()=>{
 const file=fileURLToPath(new URL('./busybox-assess.mjs',import.meta.url));
 const out=spawnSync(process.execPath,[file,'--parent','private:latest','--inventory','private',
  '--sandbox','private','--snapshot','private','--output','private'],{encoding:'utf8',env:{PATH:''}});
 assert.equal(out.status,1);
 assert.match(out.stderr,/blocked during input checks/);
 assert.doesNotMatch(out.stderr,/private:latest/);
 assert.equal(out.stdout,'');
});
function inputs(){
 const report={status:'checked',completedAt:date,database:{updatedAt:date},expectedImages:1,images:[{
  id:image,containers:[...names].reverse(),status:'checked',os:{family:'alpine',name:'3.24.2',inventory:'present'}}]};
 const queue={status:'current',scanDate:date,items:packages.map((name,i)=>({
  key:String(i).repeat(64),scope:'runtime-image',artifact:image,package:name,containers:names,
  status:'needs-review',type:'alpine',installed:prior,fixed:version
 }))};
 queue.busybox=busyboxQueue(queue,report);
 return {queue,report,unit:queue.busybox.units[0]};
}
test('repair profile matches reviewed APK simulations and layered builds',()=>{
 const script=readFileSync(new URL('./busybox-plan.sh',import.meta.url),'utf8');
 const file=readFileSync(new URL('./Dockerfile.busybox',import.meta.url),'utf8');
 for(const [branch,v] of Object.entries(versions)){
  assert(script.includes(branch+'/'+profile+') revision='+v.split('-r')[1]+';;'));
  assert(file.includes(branch+'/'+v));
 }
});
test('one sorted repair per exact parent keeps all keys, consumers and original decisions',()=>{
 const {queue,report,unit}=inputs();
 queue.items[0].fixed='1.37.0-r33';
 queue.items[0].status='confirmed';
 queue.items[1].priorReviewExpiredAt=date;
 queue.items.reverse();
 const copy=structuredClone(queue);
 assert.deepEqual(busyboxQueue(queue,report),queue.busybox);
 assert.deepEqual(queue,copy);
 assert.deepEqual(unit.names,names);
 assert.equal(unit.keys.length,3);
 assert.equal(queue.busybox.approval,false);
 assert.match(queueContext(queue,now).join(' '),/3 records into 1 image/);
 assert(!queueContext(queue,now).join(' ').includes(names[0]));
});
test('missing checks, new revisions, partial sets and review conflicts never prepare',()=>{
 for(const change of [
  (q,r)=>r.status='incomplete',(q,r)=>r.completedAt='other',(q,r)=>r.expectedImages++,
  (q,r)=>r.images[0].status='failed',(q,r)=>r.images[0].os.name='3.25.0',
  (q,r)=>r.images[0].os.inventory='missing',(q,r)=>r.images[0].containers.pop(),
  q=>q.items[0].fixed='1.37.0-r36',q=>q.items[0].fixed=null,
  q=>q.items[1].installed=version,q=>q.items.pop(),q=>q.items[2].status='mitigated',
  q=>q.items[1].status='not-rechecked',q=>q.items[1].key=q.items[0].key]){
  const {queue,report}=inputs();change(queue,report);
  assert.equal(busyboxQueue(queue,report).units.length,0);
 }
});
test('offline replay checks scan time, all consumers before and after, and prepared inventory uniqueness',()=>{
 const {queue,report}=inputs(),inventory={images:[{image}]};
 const current=()=>new Map([[image,names]]);
 const run=(time=now,list=current,verify=()=>({image,names}))=>replay(queue,report,inventory,time,list,verify);
 assert.equal(run().verified.length,1);
 assert.equal(run(now,()=>new Map()).blocked[0].reason,'consumer-drift');
 let n=0;
 assert.throws(()=>run(now,()=>n++?new Map():current()),/consumer-drift/);
 assert.throws(()=>run(now+86400000),/stale-input/);
 assert.throws(()=>run(now-1),/stale-input/);
 assert.throws(()=>replay(queue,report,inventory,now,current,undefined,candidate),/unknown-parent/);
 inventory.images.push({image});assert.throws(()=>run(),/duplicate-image/);
 queue.busybox.units[0].version='unapproved';assert.throws(()=>run(),/stale-plan/);
});
test('the offline comparison must remove the exact queue records and introduce none',()=>{
 const pair={image,prior,records:3,keys:packages.map(name=>findingKey(image,'ADV',name,prior)).sort()};
 const removed=packages.map(PkgName=>({Type:'alpine',PkgName,VulnerabilityID:'ADV',InstalledVersion:prior}));
 const after={packages:5,snapshotSha256:'snapshot',findings:[]},before={...after,findings:removed};
 const delta={status:'compared-not-approved',releaseApproval:false,unchangedOccurrences:0,noLongerDetected:removed,newlyDetected:[]};
 const result=deltaSummary(pair,before,after,delta);
 assert.equal(result.status,'compared-not-approved');
 assert.equal(result.approval,false);
 assert.equal(deltaSummary(pair,before,{...after,findings:[{}]},{...delta,newlyDetected:[{}]}).status,'unexpected-delta');
 assert.throws(()=>deltaSummary(pair,before,{...after,snapshotSha256:'other'},delta),/incomplete/);
 assert.throws(()=>deltaSummary(pair,before,after,{...delta,releaseApproval:true}),/incomplete/);
 removed[0].VulnerabilityID='different';
 assert.equal(deltaSummary(pair,before,after,delta).status,'unexpected-delta');
});
test('only the three pinned versions can change on an unchanged parent and runtime',()=>{
 const {unit}=inputs();
 const db=v=>[...packages,'libc'].map(p=>'P:'+p+'\nV:'+(p==='libc'?'1.0':v)+'\n').join('\n');
 const old=db(prior),next=db(version);
 const row={...unit,newTag:unit.candidateTag,newId:candidate,configuredUser:'101',configUnchanged:true,
  files:{'lib/apk/db/installed':createHash('sha256').update(old).digest('hex')},packages:4};
 const before={Id:image,Os:'linux',Architecture:'amd64',Config:{User:'101'},RootFS:{Layers:['a']}};
 const after={...before,Id:candidate,RootFS:{Layers:['a','b']}};
 const run=(original=old,updated=next,override={},prepared=row)=>checkPair(unit,prepared,before,{...after,...override},original,updated);
 assert.equal(run().approval,false);
 assert.throws(()=>run(old,next.replace('1.0','2.0')),/unrelated-package/);
 assert.throws(()=>run(old,old),/package-version/);
 assert.throws(()=>run(old+' ',next),/inventory-drift/);
 assert.throws(()=>run(old,next+'\nP:libc\nV:1.0'),/invalid-apk/);
 assert.throws(()=>run(old,next,{RootFS:{Layers:['c','b']}}),/parent-drift/);
 assert.throws(()=>run(old,next,{Config:{User:'0'}}),/configuration/);
 assert.throws(()=>run(old,next,{Id:image}),/image-drift/);
 assert.throws(()=>run(old,next,{},{...row,prior:version}),/prepared-input/);
});
