// Private deduplicated findings ledger, with first observation and triage deadlines.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readDecisions} from './decision-ledger.mjs';
import {applyDecisions,validateDecision} from './triage.mjs';
import {collectRunningKernel} from './running-kernel.mjs';
import {recheckKuma} from './kuma-runtime.mjs';
import {busyboxQueue} from './alpine-final/busybox-queue.mjs';
const directory='/var/lib/utilibre-maintenance';
// Counts describe scanner occurrences, not unique vulnerabilities or exploits.
// Keep unresolved/revalidation work separate from retained raw observations.
export function queueCounts(items){
 const counts={packageTargetRecords:items.length,uniqueAdvisoryIds:new Set(items.map(x=>x.id)).size};
 for(const severity of ['CRITICAL','HIGH']){
  const rows=items.filter(x=>x.severity===severity);
  counts[severity]={raw:rows.length,uniqueAdvisoryIds:new Set(rows.map(x=>x.id)).size,
   needsReview:rows.filter(x=>x.status==='needs-review').length,
   confirmed:rows.filter(x=>x.status==='confirmed').length,
   mitigated:rows.filter(x=>x.status==='mitigated').length,
   notAffected:rows.filter(x=>x.status==='not-affected').length,
   notRechecked:rows.filter(x=>x.status==='not-rechecked').length};
 }
 return counts;
}
// An unrelated failed target must not resurrect findings from a replacement
// which was actually scanned. Conversely, missing/unscanned instances retain
// their previous observations; no resolution is inferred from disappearance.
export function recheckedTarget(item,report){
 if(item.scope==='runtime-image'){
  const exact=(report.images||[]).find(x=>x.id===item.artifact);
  if(exact)return exact.status==='checked';
  return !!item.containers?.length&&item.containers.every(name=>
   (report.images||[]).some(x=>x.status==='checked'&&x.containers?.includes(name)));
 }
 if(item.scope==='host-os')return report.host?.status==='checked';
 return (report.sources||[]).some(x=>x.name===item.targetName&&x.status==='checked'&&(x.scope||'source-lock')===item.scope);
}
export function retainUnrechecked(queue,report,previous){
 const seen=new Set(queue.items.map(x=>x.key));
 return [...queue.items,...(previous.items||[]).filter(x=>!seen.has(x.key)&&!recheckedTarget(x,report)).map(x=>({...x,status:'not-rechecked'}))];
}
export function kernelCoverageReport(report,currentIdentity){
 const kernel=(report.sources||[]).find(x=>x.scope==='host-running-kernel');
 if(currentIdentity&&kernel?.status==='checked'&&kernel.sha256===currentIdentity)return report;
 // Do not edit the immutable scan or let old boot-bound decisions clear a new
 // boot. Preserve previous kernel findings as not-rechecked until rescanned.
 return {...report,status:'incomplete',sources:[...(report.sources||[]).filter(x=>x.scope!=='host-running-kernel'),
  {name:'host-running-kernel',scope:'host-running-kernel',status:'failed',note:'Running kernel is missing, changed or unverified; a fresh kernel scan is required.'}]};
}
export function findingKey(artifact,id,name,installed){
 return createHash('sha256').update([artifact,id,name,installed].join('\n')).digest('hex');
}
// Debian limits CVE-2013-4392 to systemd with SELinux. A new boot, an
// unreadable LSM list or a partial assessment invalidates the observation.
export function selinuxReviewKeys(digest,items,identity,lsm){
 if(!/^[a-f0-9]{64}$/.test(identity)||typeof lsm!=='string')return [];
 const modules=lsm.trim();
 if(!/^[a-z0-9_-]+(,[a-z0-9_-]+)*$/.test(modules)||
    !modules.split(',').includes('capability')||modules.includes('selinux'))return [];
 const binding=createHash('sha256').update(['selinux-boot-v1',identity,modules].join('\n')).digest('hex');
 if(binding!==digest)return [];
 const packages=new Set(['systemd','systemd-sysv','libsystemd0','libsystemd-shared','libudev1',
  'udev','libpam-systemd','systemd-timesyncd','libnss-systemd','libnss-myhostname',
  'libnss-resolve','systemd-resolved','systemd-cryptsetup']);
 return items.filter(row=>row.status==='needs-review'&&row.id==='CVE-2013-4392'&&
  row.type==='debian'&&row.severity==='LOW'&&packages.has(row.package)&&
  ((row.scope==='host-os'&&row.artifact==='host-dpkg')||
   (row.scope==='runtime-image'&&/^sha256:[0-9a-f]{64}$/.test(row.artifact)&&row.containers?.length))&&
  row.key===findingKey(row.artifact,row.id,row.package,row.installed)).map(row=>row.key);
}
export function findingsQueue(report,previous={items:[]},now=new Date().toISOString()){
 const old=new Map((previous.items||[]).map(x=>[x.key,x]));const found=new Map();
 const continuity=new Map();
 const scanDate=report.completedAt||report.date;
 const previousIds=new Set((previous.items||[]).map(row=>row.id));
 const compared=Number.isFinite(Date.parse(previous.scanDate))&&Date.parse(previous.scanDate)<Date.parse(scanDate);
 const lineage=(scope,name,f)=>[scope,name,f.id,f.package,f.installed].join('\n');
 for(const item of previous.items||[])for(const name of item.scope==='runtime-image'?item.containers||[]:[item.targetName||item.artifact]){
  const key=lineage(item.scope,name,item),prior=continuity.get(key);
  if(!prior||Date.parse(item.firstSeen)<Date.parse(prior))continuity.set(key,item.firstSeen);
 }
 const targets=[...(report.images||[]).map(x=>({...x,name:x.id,scope:'runtime-image'})),...(report.sources||[]).map(x=>({...x,scope:x.scope||'source-lock'})),{...report.host,name:'host-dpkg',scope:'host-os'}];
 for(const t of targets)for(const f of t.findings||[]){
  // Same package in multiple paths/layers is one target finding, not many incidents.
  const artifact=t.sha256?`${t.name}@sha256:${t.sha256}`:t.name;
  const key=findingKey(artifact,f.id,f.package,f.installed);
  if(found.has(key))continue;
  // Rebuilding an image must reopen exact-image decisions, not restart the
  // deadline for unchanged vulnerable packages serving the same application.
  const seen=[old.get(key)?.firstSeen,...(t.scope==='runtime-image'?t.containers||[]:[t.name]).map(name=>continuity.get(lineage(t.scope,name,f)))].filter(x=>Number.isFinite(Date.parse(x)));
  const firstSeen=seen.length?new Date(Math.min(...seen.map(Date.parse))).toISOString():now;
  const hours={CRITICAL:24,HIGH:72,MEDIUM:168,LOW:720,UNKNOWN:168}[f.severity]||168;
  // Classify observations once per scan. Recording a review reruns the
  // builder on the same scan and must not erase the comparison.
  const prior=old.get(key);
  let observation='unknown';
  if(compared){
   if(prior)observation='repeat';
   else if(seen.length)observation='replacement';
   else if(previous.status==='current')observation='first-seen';
  }else if(previous.scanDate===scanDate&&prior?.observation)observation=prior.observation;
  const firstAdvisory=observation==='first-seen'&&(compared?!previousIds.has(f.id):prior?.firstAdvisory===true);
  found.set(key,{...f,key,observation,firstAdvisory,firstSeen,lastSeen:now,reviewBy:new Date(Date.parse(firstSeen)+hours*3600000).toISOString(),owner:'admin@utilibre.org',status:'needs-review',scope:t.scope,artifact,targetName:t.name,containers:t.containers||[]});
 }
 return {date:now,scanDate:report.completedAt||report.date,status:report.status==='checked'?'current':'incomplete',items:[...found.values()],note:'Deadlines are operator triage targets, not guaranteed fixes. Entries are scanner findings, not proven exploits. A missing result in an incomplete scan never proves resolution.'};
}
// The aggregate summary never needs the operator's rationale. Preserve
// only the expiry of a previously reviewed, exact key for private reporting.
export function reviewedItems(items,decisions,now,verifiedConditions){
 const history=new Map(decisions.map(d=>[d.key,d]));
 return applyDecisions(items,decisions,now,verifiedConditions).map(row=>{
  if(row.status!=='needs-review')return row;
  const prior=history.get(row.key);
  const expiry=Date.parse(prior?.expiresAt);
  if(!['mitigated','not-affected'].includes(prior?.status)||
     !(Date.parse(prior.reviewedAt)<expiry&&expiry<=now))return row;
  try{validateDecision(prior,Date.parse(prior.reviewedAt));}catch{return row;}
  return {...row,priorReviewExpiredAt:prior.expiresAt};
 });
}
export async function run(){
 await mkdir(directory,{recursive:true,mode:0o700});
 const observed=JSON.parse(await readFile(directory+'/security.json','utf8'));
 let identity;try{identity=(await collectRunningKernel()).sha256;}catch{identity=null;}
 const report=kernelCoverageReport(observed,identity);
 let previous;try{previous=JSON.parse(await readFile(directory+'/security-queue.json','utf8'));}catch{previous={items:[]};}
 const queue=findingsQueue(report,previous);
 // Preserve unresolved observations across failed/partial scans.
 if(report.status!=='checked'){
  queue.items=retainUnrechecked(queue,report,previous);
 }
 const currentKeys=new Set(queue.items.map(item=>item.key));
 const decisions=[];
 const conditions=new Map();
 for await(const decision of readDecisions(directory+'/security-decisions.json')){
  if(currentKeys.has(decision.key))decisions.push(decision);
  if(decision.condition&&Date.parse(decision.expiresAt)>Date.now()){
   const condition=decision.condition;
   conditions.set(condition.kind+':'+condition.sha256,condition);
  }
 }
 const verifiedConditions=new Set();queue.reviewConditions=[];
 for(const value of conditions.values()){
  let verified=false;
  try{
   let keys=[];
   if(value.kind==='superseded-go-v1'){
    const {verifyReview}=await import('./security-20261109/superseded-go-condition.mjs');
    keys=[...verifyReview(value.sha256)];
   }else if(value.kind==='glibc-locale-v1'&&report.status==='checked'){
    const {verifyLocaleReview}=await import('./glibc-locale/condition.mjs');
    keys=verifyLocaleReview(value.sha256,queue.items);
   }else if(value.kind==='shadow-runtime-v1'){
    const {verifyShadowReview}=await import('./shadow-runtime-condition.mjs');
    keys=verifyShadowReview(value.sha256,queue.items);
   }else if(value.kind==='ksmbd-boot-v1'){
    const {verifyKsmbdReview}=await import('./compare-kernel-review.mjs');
    keys=await verifyKsmbdReview(value.sha256,queue.items);
   }else if(value.kind==='selinux-boot-v1'&&report.status==='checked'){
    const modules=await readFile('/sys/kernel/security/lsm','utf8');
    keys=selinuxReviewKeys(value.sha256,queue.items,identity,modules);
   }else if(value.kind==='gathio-direct-v1'){
    const {verifyDirectReview}=await import('./gathio-js-20261216/direct-condition.mjs');
    keys=verifyDirectReview(value.sha256,queue.items);
   }
   for(const key of keys)verifiedConditions.add(value.sha256+':'+key);
   verified=keys.length>0;
  }catch{/* Missing evidence is not acceptance. */}
  queue.reviewConditions.push({...value,verified});
 }
 queue.items=reviewedItems(queue.items,decisions,Date.now(),verifiedConditions);
 queue.items=recheckKuma(queue.items,report.status==='checked');
 queue.busybox=busyboxQueue(queue,report);
 await writeFile(directory+'/security-queue.json.tmp',JSON.stringify(queue,null,2)+'\n',{mode:0o600});await rename(directory+'/security-queue.json.tmp',directory+'/security-queue.json');
 const counts=queueCounts(queue.items);
 console.log(`Private review queue (${queue.status}): ${counts.packageTargetRecords} raw package/target records; ${counts.CRITICAL.raw} critical / ${counts.HIGH.raw} high raw. Awaiting review, including replacement-image revalidation: ${counts.CRITICAL.needsReview} critical / ${counts.HIGH.needsReview} high. These are not unique vulnerabilities or a security clearance.`);
 return queue;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run();
