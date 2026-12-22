// Operator-only review records. No wildcard/indefinite suppression or auto-approval.
import {readFile,open,rm,stat} from 'node:fs/promises';
import {replaceDecisions} from './decision-ledger.mjs';
import {pathToFileURL} from 'node:url';
const directory='/var/lib/utilibre-maintenance';
export function validateDecision(value,now=Date.now()){
 if(!value||!/^[a-f0-9]{64}$/.test(value.key)||!['confirmed','mitigated','not-affected'].includes(value.status))throw Error('Exact finding key and supported review status required');
 if(typeof value.reason!=='string'||value.reason.trim().length<20||value.reason.length>1200)throw Error('An evidence-backed reason (20–1200 characters) is required');
 const expiry=Date.parse(value.expiresAt);
 if(!Number.isFinite(expiry)||expiry<=now||expiry>now+30*86400000)throw Error('Review expiry must be in the next 30 days');
 if(value.condition!==undefined&&(!value.condition||Object.keys(value.condition).sort().join(',')!=='kind,sha256'||!['superseded-go-v1','shadow-runtime-v1','ksmbd-boot-v1','gathio-direct-v1','selinux-boot-v1','glibc-locale-v1'].includes(value.condition.kind)||!/^[a-f0-9]{64}$/.test(value.condition.sha256)))throw Error('Unsupported or malformed review condition');
 if(value.condition?.kind==='glibc-locale-v1'&&(value.status!=='mitigated'||expiry>now+7*86400000))throw Error('Locale reviews are temporary mitigations for up to seven days');
 if(value.condition?.kind==='selinux-boot-v1'&&value.status!=='not-affected')throw Error('Invalid SELinux review status');
 return {key:value.key,status:value.status,reason:value.reason.trim(),expiresAt:new Date(expiry).toISOString(),reviewedAt:new Date(now).toISOString(),...(value.condition?{condition:{...value.condition}}:{})};
}
// Operator-reviewed exact decisions only. Validate the entire set before any
// write, so one invalid/stale entry cannot leave a partially accepted batch.
export function validateBatch(value,queue,now=Date.now()){
 if(value?.schemaVersion!==1||queue.status!=='current'||value.scanDate!==queue.scanDate||
    !Number.isFinite(Date.parse(value.scanDate))||Date.parse(value.scanDate)>now||now-Date.parse(value.scanDate)>86400000)
  throw Error('Batch requires the exact current, completed scan from the last 24 hours');
 if(!Array.isArray(value.decisions)||!value.decisions.length||value.decisions.length>5000)throw Error('Batch needs 1–5000 reviewed decisions');
 const known=new Map(queue.items.map(i=>[i.key,i])),seen=new Set();
 return value.decisions.map(row=>{
  const d=validateDecision(row,now),item=known.get(d.key);
  if(!item||item.status==='not-rechecked'||seen.has(d.key))throw Error('Unknown, unverified or duplicate batch finding');
  seen.add(d.key);return d;
 });
}
export function applyDecisions(items,decisions,now=Date.now(),verifiedConditions=new Set()){
 const byKey=new Map(decisions.map(x=>[x.key,x]));
 return items.map(item=>{
  // A retained observation is historical until its target is scanned again.
  // Even an unexpired decision cannot establish today's runtime boundary.
  if(item.status==='not-rechecked')return item;
  const decision=byKey.get(item.key);
  if(!decision||Date.parse(decision.expiresAt)<=now)return item;
  // An archived-source review depends on current guard/runtime evidence, not
  // just the old source hash. Missing/failed verification reopens the finding.
  if(decision.condition&&!verifiedConditions.has(decision.condition.sha256+':'+item.key))return {...item,status:'needs-review',decision:undefined};
  try{
   const reviewed=Date.parse(decision.reviewedAt);
   if(!Number.isFinite(reviewed)||reviewed>now+300000)throw Error('Invalid review time');
   validateDecision(decision,reviewed);
  }catch{return item;}
  return {...item,status:decision.status,decision};
 });
}
export async function run(args=process.argv.slice(2)){
 const queue=JSON.parse(await readFile(directory+'/security-queue.json','utf8'));
 if(args[0]==='list'&&args.length===1){
  console.log(JSON.stringify(queue.items.filter(x=>['CRITICAL','HIGH'].includes(x.severity)),null,2));return;
 }
 if(!['record','record-batch'].includes(args[0])||args.length!==2)throw Error('Use: node deployment/maintenance/triage.mjs list | record | record-batch /absolute/review.json');
 if(!args[1].startsWith('/'))throw Error('Use an absolute private review-file path');
 let lock;try{lock=await open(directory+'/triage-write.lock','wx',0o600);}catch(error){if(error.code==='EEXIST')throw Error('Review writer locked; verify no writer is running before removing a stale triage-write.lock');throw error;}
 try{
 await lock.writeFile(JSON.stringify({pid:process.pid,date:new Date().toISOString()})+'\n');
 if((await stat(args[1])).size>8*1024**2)throw Error('Review file exceeds 8 MiB');
 const text=await readFile(args[1],'utf8');if(Buffer.byteLength(text)>8*1024**2)throw Error('Review file exceeds 8 MiB');
 const value=JSON.parse(text),batch=args[0]==='record-batch';
 const accepted=batch?validateBatch(value,queue):[validateDecision(value)];
 if(accepted.some(d=>!queue.items.some(x=>x.key===d.key)))throw Error('Finding is not in the current queue');
 if(batch){const scan=JSON.parse(await readFile(directory+'/security.json','utf8'));if(scan.status!=='checked'||scan.completedAt!==value.scanDate)throw Error('Scan changed; review batch again');}
 await replaceDecisions(directory+'/security-decisions.json',accepted);
 const {run:buildQueue}=await import('./build-queue.mjs');await buildQueue();
 console.log(batch?`${accepted.length} exact reviewed decisions recorded; expire automatically. Raw scan remains unchanged.`:'Exact finding review recorded; expires automatically. Raw scan remains unchanged.');
 }finally{await lock.close();await rm(directory+'/triage-write.lock');}
}
// Let this module finish evaluating before the CLI dynamically loads the queue
// builder, which imports applyDecisions from here. A top-level await deadlocks
// that import cycle after saving a decision but before rebuilding the queue.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(error=>{
 console.error(error.message);process.exitCode=1;
});
