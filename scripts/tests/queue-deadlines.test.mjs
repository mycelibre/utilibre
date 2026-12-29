import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('review deadlines group existing decisions by UTC day without altering the ledger',t=>{
 const directory=mkdtempSync(join(tmpdir(),'utilibre-queue-'));
 t.after(()=>rmSync(directory,{recursive:true}));
 const file=join(directory,'queue.json');
 const cmd=new URL('../validate-security-queue.mjs',import.meta.url).pathname;
 const validate=()=>execFileSync(process.execPath,[cmd,'--file',file,'--require'],{encoding:'utf8',stdio:'pipe'});
 const now=Date.now();
 const day=n=>new Date(now+n*86400000).toISOString();
 const items=['HIGH','LOW','CRITICAL','HIGH'].map((severity,i)=>{
  const key=String(i).repeat(64),status='mitigated';
  return {key,severity,status,id:'synthetic-'+i,package:'private-package',containers:[],
   decision:{key,status,reason:'synthetic reason',reviewedAt:day(-1),expiresAt:day([3,1,1,9][i])}};
 });
 const data=JSON.stringify({status:'current',scanDate:day(0),items});
 writeFileSync(file,data);
 const out=validate();
 assert.deepEqual(out.split('\n').filter(line=>line.startsWith('Review by')),[
  `Review by ${day(1).slice(0,10)} UTC: 2 existing decisions (1 critical, 0 high)`,
  `Review by ${day(3).slice(0,10)} UTC: 1 existing decisions (0 critical, 1 high)`
 ]);
 assert.doesNotMatch(out,/private-package|synthetic reason/);
 assert.equal(readFileSync(file,'utf8'),data);
 writeFileSync(file,data.replace(day(3),day(-1)));
 assert.throws(validate,err=>err.status===1&&err.stderr.includes('decision expired'));
});

test('ledger failures distinguish outstanding records from validation errors and keep private fields out',t=>{
 const dir=mkdtempSync(join(tmpdir(),'queue-summary-'));
 t.after(()=>rmSync(dir,{recursive:true}));
 const file=join(dir,'input.json'),cmd=new URL('../validate-security-queue.mjs',import.meta.url).pathname;
 const date=days=>new Date(Date.now()+days*86400000).toISOString();
 const make=(i,status,severity)=>{
  const key=i.toString(16).padStart(64,'0');
  return {key,id:'synthetic-'+i,package:'private-fixture',severity,status,containers:[],
   ...(status==='needs-review'?{}:{decision:{key,status,reason:'synthetic evidence',reviewedAt:date(-2),expiresAt:date(-1)}})};
 };
 const check=(items,status='current',scanDate=date(-0.1))=>{
  const data=JSON.stringify({status,scanDate,items});
  writeFileSync(file,data);
  let result;
  assert.throws(()=>execFileSync(process.execPath,[cmd,'--file',file,'--require'],{encoding:'utf8',stdio:'pipe'}),e=>{
   result=e.stdout+e.stderr;
   return e.status===1;
  });
  assert.equal(readFileSync(file,'utf8'),data);
  assert.doesNotMatch(result,/private-fixture|synthetic evidence/);
  return result;
 };
 const items=Array.from({length:23},(_,i)=>make(i,'mitigated','HIGH'));
 items.push(make(24,'needs-review','CRITICAL'),make(25,'needs-review','HIGH'));
 const result=check(items);
 assert.match(result,/Expired decisions: 23 \(0 critical, 23 high\)/);
 assert.match(result,/Awaiting review: 2 \(1 critical, 1 high\)/);
 assert.match(result,/Open records: 25 \(1 critical, 24 high\)/);
 const reopened={...make(26,'needs-review','HIGH'),priorReviewExpiredAt:date(-1)};
 const old={...make(27,'not-rechecked','LOW'),priorReviewExpiredAt:date(-1)};
 const mix=check([items[0],items[23],reopened,old]);
 assert.match(mix,/Expired decisions: 2 \(0 critical, 2 high\)/);
 assert.match(mix,/Of those, already reopened: 1 \(0 critical, 1 high\)/);
 assert.match(mix,/Awaiting review: 2 \(1 critical, 1 high\)/);
 assert.match(mix,/Open records: 4 \(1 critical, 2 high\)/);
 for(const priorReviewExpiredAt of [date(1),'private-fixture',null,0]){
  const invalid=check([{...reopened,priorReviewExpiredAt}]);
  assert.match(invalid,/priorReviewExpiredAt is invalid/);
  assert.match(invalid,/Expired decisions: 0 /);
 }
 const valid=make(0,'not-affected','HIGH');
 assert.match(check([{...valid,status:'private-fixture',severity:'synthetic evidence'}]),/status is invalid/);
 assert.match(check([valid],'current','private-fixture'),/scanDate must be/);
 valid.decision.expiresAt=date(2);
 assert.match(check([valid,valid]),/duplicate/i);
 assert.match(check([valid],'incomplete'),/incomplete/);
 assert.match(check([valid],'current',date(1)),/future/);
 assert.match(check([{...valid,decision:{...valid.decision,reviewedAt:date(1)}}]),/future/);
 assert.match(check([{...valid,decision:{...valid.decision,reviewedAt:[date(-1)]}}]),/not a timestamp/);
 writeFileSync(file,'{"id":private-fixture}');
 assert.throws(()=>execFileSync(process.execPath,[cmd,'--file',file,'--require'],{encoding:'utf8',stdio:'pipe'}),e=>{
  assert.equal(e.status,1);
  assert.match(e.stderr,/invalid JSON/);
  assert.doesNotMatch(e.stdout+e.stderr,/private-fixture/);
  assert.ok(!e.stderr.includes(file));
  return true;
 });
});
