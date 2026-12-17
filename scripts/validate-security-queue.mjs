#!/usr/bin/env node
// Machine-check the security decision ledger. The queue may live outside the
// repository, so CI treats an absent file as a skip unless --require is set.
import {readFile} from 'node:fs/promises';

const args=process.argv.slice(2);
const requireQueue=args.includes('--require');
const fileIndex=args.indexOf('--file');
const file=fileIndex>=0?args[fileIndex+1]:(process.env.UTILIBRE_SECURITY_QUEUE||'/var/lib/utilibre-maintenance/security-queue.json');
const severities=new Set(['CRITICAL','HIGH','MEDIUM','LOW','UNKNOWN']);
const statuses=new Set(['mitigated','not-affected','needs-review']);
const week=7*24*60*60*1000;

let queue;
try{
 queue=JSON.parse(await readFile(file,'utf8'));
}catch(error){
 if(error.code==='ENOENT'&&!requireQueue){
  console.log(`security queue: skipped (${file} is absent; pass --require to enforce)`);
  process.exit(0);
 }
 console.error(`security queue: cannot read ${file}: ${error.message}`);
 process.exit(1);
}

const errors=[];
const now=Date.now();
const counts={};
const severityCounts={};
let expiring=0;
const deadlines=new Map();

if(!Array.isArray(queue.items)||!queue.items.length)errors.push('items must be a non-empty array');
if(!Number.isFinite(Date.parse(queue.scanDate)))errors.push('scanDate must be an ISO timestamp');
if(typeof queue.status!=='string'||!queue.status)errors.push('status must be a non-empty string');

for(const [index,item] of (queue.items||[]).entries()){
 const at=`items[${index}]`;
 if(typeof item.id!=='string'||!item.id)errors.push(`${at}.id is missing`);
 if(typeof item.package!=='string'||!item.package)errors.push(`${at}.package is missing`);
 if(!severities.has(item.severity))errors.push(`${at}.severity ${JSON.stringify(item.severity)} is invalid`);
 if(!statuses.has(item.status))errors.push(`${at}.status ${JSON.stringify(item.status)} is invalid`);
 if(!/^[0-9a-f]{64}$/.test(item.key||''))errors.push(`${at}.key is not a sha256 hex digest`);
 if(!Array.isArray(item.containers))errors.push(`${at}.containers is not an array`);
 counts[item.status]=(counts[item.status]||0)+1;
 severityCounts[item.severity]=(severityCounts[item.severity]||0)+1;
 if(item.status==='needs-review')continue;
 const decision=item.decision;
 if(!decision||typeof decision!=='object'){errors.push(`${at}.decision is missing`);continue;}
 if(decision.key!==item.key)errors.push(`${at}.decision.key does not match item.key`);
 if(decision.status!==item.status)errors.push(`${at}.decision.status does not match item.status`);
 if(typeof decision.reason!=='string'||!decision.reason.trim())errors.push(`${at}.decision.reason is empty`);
 const reviewed=Date.parse(decision.reviewedAt);
 const expires=Date.parse(decision.expiresAt);
 if(!Number.isFinite(reviewed))errors.push(`${at}.decision.reviewedAt is not a timestamp`);
 if(!Number.isFinite(expires))errors.push(`${at}.decision.expiresAt is not a timestamp`);
 else if(expires<=now)errors.push(`${at}.decision expired at ${decision.expiresAt}`);
 else if(expires-now<week){
  expiring++;
  const day=new Date(expires).toISOString().slice(0,10);
  const group=deadlines.get(day)??{total:0,critical:0,high:0};
  group.total++;
  if(item.severity==='CRITICAL')group.critical++;
  if(item.severity==='HIGH')group.high++;
  deadlines.set(day,group);
 }
}

console.log(`Queue snapshot: ${queue.scanDate}`);
for(const day of [...deadlines.keys()].sort()){
 const {total,critical,high}=deadlines.get(day);
 console.log(`Review by ${day} UTC: ${total} existing decisions (${critical} critical, ${high} high)`);
}

if(counts['needs-review'])errors.push(`${counts['needs-review']} records still need review`);

if(errors.length){
 console.error(`security queue: ${errors.length} problem(s) in ${file}`);
 for(const error of errors.slice(0,20))console.error(`  ${error}`);
 if(errors.length>20)console.error(`  ... ${errors.length-20} more`);
 process.exit(1);
}

const severitySummary=Object.entries(severityCounts).map(([name,count])=>`${name} ${count}`).join(', ');
console.log(
 `security queue: ${queue.items.length} items, ${counts['needs-review']||0} needs-review, `+
 `${counts.mitigated||0} mitigated, ${counts['not-affected']||0} not-affected`
);
console.log(`severity: ${severitySummary}`);
console.log(`decisions expiring within 7 days: ${expiring} (warning)`);
