// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {assess,binding,releaseSummary} from './release-evidence.mjs';
import {frontendStage} from './frontend-stage.mjs';

const sha='a'.repeat(64),now=Date.parse('2026-12-24T00:00:00Z');
const at=minutes=>new Date(now+minutes*60000).toISOString();
const target={id:'fixture',commit:sha.slice(0,40),inputs:sha,patches:sha,source:sha,candidate:'sha256:'+sha,
  rollback:'sha256:'+'b'.repeat(64),scopes:['task','sign-in','restore','rollback','upgrade','kuma-runtime','edge']};
const records=['built','task','sign-in','restore','rollback','upgrade','kuma-runtime','released','edge','scan'].map((stage,i)=>({
  id:target.id,binding:binding(target),stage,image:target.candidate,at:at(i-11),expires:at(60),
  report:sha,status:'passed',running:target.candidate,database:sha,databaseAt:at(-34),inventory:sha,coverage:'complete'}));
test('exact candidates need separate coherent post-release and task receipts',()=>{
  const state=(rows)=>assess(target,rows,now);
  assert.deepEqual(state(records),{id:'fixture',stage:'rescanned',pending:[]});
  for(const [index,stage] of ['proposed','built','built','built','built','built','built','rehearsed','rescanned','released'].entries()){
    const result=state(records.filter((_,i)=>index!==i));
    assert.equal(result.stage,stage);
    assert.ok(result.pending.length);
  }
  for(const field of ['inputs','patches','source','commit','candidate','rollback']){
    const newer={...target,[field]:target[field].replace(/.$/,'d')};
    assert.equal(assess(newer,records,now).stage,'proposed');
  }
  for(const mutation of [{status:'failed'},{at:at(-12)},{at:at(1)},{expires:at(0)},{databaseAt:at(-2200)},
    {coverage:'unknown'},{image:target.rollback},{running:target.rollback},{inventory:'invalid'}]){
    assert.equal(state([...records.slice(0,-1),{...records.at(-1),...mutation}]).stage,'released');
  }
  assert.ok(state([...records,records[0]]).pending.length);
  assert.match(releaseSummary([target],records,now),/rescanned 1/);
  const omit=stage=>records.filter(r=>r.stage!==stage);
  assert.match(releaseSummary([target],omit('edge'),now),/rescanned 1.*edge pending 1, scan pending 0/);
  assert.match(releaseSummary([target],omit('scan'),now),/rescanned 0.*scan pending 1/);
  assert.match(releaseSummary([target],[],now),/proposed 1.*Pending checks on 1.*edge pending 1, scan pending 1/);
  assert.match(releaseSummary([target,target],records,now),/pending/);
  assert.match(releaseSummary([target],null,now),/pending/);
});
for(const dir of ['frontend','.'])test('pinned source and deterministic lock staging for '+dir,t=>{
  const root=mkdtempSync(join(tmpdir(),'release-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid',...args],{cwd:root,encoding:'utf8'}).trim();
  git('init','-q');
  mkdirSync(join(root,dir),{recursive:true});
  writeFileSync(join(root,dir,'package.json'),'{}');
  git('add','.');git('commit','-qm','fixture');
  const commit=git('rev-parse','HEAD'),manifest={dependencies:{test:'1.2.3'}};
  const lock=JSON.stringify({packages:{'':manifest}}),path=join(root,'pin');
  writeFileSync(path,lock);
  const stage=(revision,hash)=>frontendStage(root,revision,path,hash,dir);
  const hash=createHash('sha256').update(lock).digest('hex');
  assert.throws(()=>stage(commit,sha));
  assert.throws(()=>stage('0'.repeat(40),hash));
  const caller=stage(commit,hash);
  assert.throws(()=>caller.stage({}));
  const proof=caller.stage(manifest);
  assert.deepEqual(proof,caller.stage(manifest));
  assert.equal(readFileSync(join(root,dir,'package-lock.json'),'utf8'),lock);
  assert.equal(caller.original(dir==='.'?'package.json':'frontend/package.json'),'{}');
});
