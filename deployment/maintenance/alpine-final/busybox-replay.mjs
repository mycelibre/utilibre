// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Explicit operator step. The daily queue does not run images. Never pull a
// tag, reuse a service's mounts, or accept metadata as a release assessment.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {busyboxQueue,packages} from './busybox-queue.mjs';

const directory='/var/lib/utilibre-maintenance/';
const sha=value=>createHash('sha256').update(value).digest('hex');
const check=(condition,reason)=>{if(!condition)throw Error(reason);};
const sameNames=(left,right)=>Array.isArray(left)&&isDeepStrictEqual([...left].sort(),right);
function installed(text){
 const result=new Map();
 for(const entry of text.trim().split(/\n\n+/)){
  const fields=entry.split('\n');
  const get=prefix=>{
   const values=fields.filter(line=>line.startsWith(prefix));
   check(values.length===1&&values[0].length>2,'invalid-apk-inventory');
   return values[0].slice(2);
  };
  const name=get('P:');
  check(!result.has(name),'invalid-apk-inventory');
  result.set(name,get('V:'));
 }
 return result;
}
function validatePrepared(unit,row){
 check(row?.image===unit.image&&row.newTag===unit.candidateTag&&/^sha256:[a-f0-9]{64}$/.test(row.newId)&&
  row.newId!==row.image&&row.branch===unit.branch&&row.prior===unit.prior&&row.version===unit.version&&
  sameNames(row.names,unit.names)&&row.configUnchanged===true,'prepared-input-drift');
}
export function checkPair(unit,row,before,after,original,candidate){
 validatePrepared(unit,row);
 check(before.Id===unit.image&&after.Id===row.newId&&before.Os==='linux'&&after.Os==='linux'&&
  before.Architecture==='amd64'&&after.Architecture==='amd64','image-drift');
 check(before.Config?.User===row.configuredUser&&isDeepStrictEqual(before.Config,after.Config),'configuration-changed');
 const layers=before.RootFS?.Layers,next=after.RootFS?.Layers;
 check(layers?.length>0&&next?.length===layers.length+1&&isDeepStrictEqual(layers,next.slice(0,-1)),'parent-drift');
 check(sha(original)===row.files?.['lib/apk/db/installed'],'inventory-drift');
 const prior=installed(original),updated=installed(candidate);
 check(prior.size===row.packages&&updated.size===prior.size,'package-count-changed');
 for(const name of packages){
  check(prior.get(name)===unit.prior&&updated.get(name)===unit.version,'package-version-drift');
  prior.set(name,unit.version);
 }
 check(isDeepStrictEqual(prior,updated),'unrelated-package-changed');
 return {image:unit.image,candidate:after.Id,names:unit.names,prior:unit.prior,version:unit.version,
  installedSha256:sha(candidate),packages:updated.size,records:unit.keys.length,keys:unit.keys,approval:false};
}
function docker(...args){
 try{return execFileSync('docker',['--host','unix:///var/run/docker.sock',...args],{
  timeout:60000,maxBuffer:16*1024**2,encoding:'utf8',stdio:['ignore','pipe','pipe']});}
 catch{throw Error('local-docker-check-failed');}
}
export function consumers(command=docker){
 // Disposable containers may exit between ps and inspect. Discard the
 // entire failed read and retry once. Never salvage partial output.
 for(let attempt=0;attempt<2;attempt++){
  const ids=command('ps','-aq','--no-trunc').trim().split(/\s+/);
  check(new Set(ids).size===ids.length&&ids.every(id=>/^[a-f0-9]{64}$/.test(id)),'invalid-container-list');
  let rows;
  try{
   rows=command('container','inspect','--format','{{.Id}} {{.Image}} {{.Name}}',...ids).trim().split('\n');
  }catch(error){
   if(attempt||error.message!=='local-docker-check-failed')throw error;
   continue;
  }
  check(rows.length===ids.length,'invalid-container-list');
  const result=new Map();
  for(const [index,line] of rows.entries()){
   const match=/^([a-f0-9]{64}) (sha256:[a-f0-9]{64}) \/([\w][\w.-]*)$/.exec(line);
   check(match&&match[1]===ids[index],'invalid-container-list');
   const [, ,id,name]=match;
   if(!result.has(id))result.set(id,[]);
   result.get(id).push(name);
  }
  return result;
 }
}
function readPackages(id){
 return docker('run','--rm','--pull=never','--network=none','--read-only','--cap-drop=ALL',
  '--security-opt=no-new-privileges','--user=65534:65534','--memory=96m','--pids-limit=12',
  '--cpus=.5','--log-driver=none','--no-healthcheck','--entrypoint=/bin/cat',id,'/lib/apk/db/installed');
}
function verify(unit,row){
 validatePrepared(unit,row);
 const [a,b]=JSON.parse(docker('image','inspect',unit.image,unit.candidateTag));
 check(a.Id===unit.image&&b.Id===row.newId,'image-drift');
 return checkPair(unit,row,a,b,readPackages(a.Id),readPackages(b.Id));
}
export function replay(queue,report,inventory,now=Date.now(),list=consumers,verifyPair=verify,parent=null){
 const plan=busyboxQueue(queue,report);
 check(plan.status==='planned'&&isDeepStrictEqual(plan,queue.busybox),'stale-plan');
 const age=now-Date.parse(plan.scanDate),dbAge=now-Date.parse(report.database?.updatedAt);
 check(age>=0&&age<86400000&&dbAge>=0&&dbAge<48*3600000,'stale-input');
 const rows=new Map(inventory.images.map(row=>[row.image,row]));
 check(rows.size===inventory.images.length,'duplicate-image');
 const units=parent===null?plan.units:plan.units.filter(unit=>unit.image===parent);
 check(parent===null||units.length===1,'unknown-parent');
 const current=list(),verified=[],blocked=parent===null?[...plan.blocked]:[];
 for(const unit of units){
  try{
   check(sameNames(current.get(unit.image),unit.names),'consumer-drift');
   check(rows.has(unit.image),'not-prepared');
   verified.push(verifyPair(unit,rows.get(unit.image)));
  }catch(error){
   const reason=/^[a-z-]{1,48}$/.test(error.message)?error.message:'invalid-input';
   blocked.push({image:unit.image,reason});
  }
 }
 const final=list();
 for(const item of verified)check(sameNames(final.get(item.image),item.names),'consumer-drift');
 return {scanDate:plan.scanDate,profile:plan.profile,approval:false,verified,blocked};
}
export function replayCurrent(inventory,parent=null){
 const read=file=>JSON.parse(readFileSync(file,'utf8'));
 return replay(read(directory+'security-queue.json'),read(directory+'security.json'),read(inventory),Date.now(),consumers,verify,parent);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  check(process.argv.length===3,'expected-private-inventory');
  const result=replayCurrent(process.argv[2]);
  console.log(JSON.stringify(result,null,2));
  if(result.blocked.length)process.exitCode=2;
 }catch{
  console.error('Cannot verify prepared images. Check scan freshness, queue binding, private inputs and local Docker.');
  process.exitCode=1;
 }
}
