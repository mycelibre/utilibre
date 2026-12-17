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
