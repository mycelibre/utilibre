// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {matchingKeys} from './condition.mjs';
import {validateDecision} from '../triage.mjs';

const image = 'sha256:' + 'a'.repeat(64);
const row = {scope:'runtime-image',id:'CVE-2026-146838',artifact:image,package:'libc6',
  type:'debian',severity:'HIGH',installed:'1',containers:['b','a']};
row.key = createHash('sha256').update([image,row.id,row.package,row.installed].join('\n')).digest('hex');
const observation = {image,container:'b'.repeat(64),started:'2026-12-22',ctype:'builtin'};
const evidence = {a:observation,b:{...observation,container:'c'.repeat(64)}};
const manifest = {schemaVersion:1,bindings:[{key:row.key,roles:['a','b']}],evidence};

test('locale review requires all roles and the exact installed advisory',()=>{
  assert.deepEqual(matchingKeys(manifest,[row],evidence),[row.key]);
  assert.deepEqual(matchingKeys(manifest,[{...row,type:'ubuntu',severity:'MEDIUM'}],evidence),[row.key]);
  for(const delta of [{fixed:'2'},{installed:'2'},{id:'other'},{package:'locales'},
    {scope:'host-os'},{severity:'CRITICAL'},{type:'alpine'},{status:'not-rechecked'},{type:'ubuntu'},
    {containers:['b']},{containers:['a','b','c']}]) {
    assert.deepEqual(matchingKeys(manifest,[{...row,...delta}],evidence),[]);
  }
});

test('missing role, restart, image or locale drift reopens the finding',()=>{
  assert.deepEqual(matchingKeys(manifest,[row],{b:evidence.b}),[]);
  for (const delta of [{container:'d'.repeat(64)},{started:'changed'},{image:'changed'},{ctype:'changed'}]) {
    assert.deepEqual(matchingKeys(manifest,[row],{...evidence,a:{...observation,...delta}}),[]);
  }
});

test('locale decision is time limited and cannot be marked not affected',()=>{
  const now=Date.now();
  const decision={key:row.key,reason:'Synthetic data for a conditional locale review.',
    status:'mitigated',expiresAt:new Date(now+7*86400000).toISOString(),condition:{kind:'glibc-locale-v1',sha256:'f'.repeat(64)}};
  assert.equal(validateDecision(decision,now).status,'mitigated');
  assert.throws(()=>validateDecision({...decision,status:'not-affected'},now),/temporary/);
  assert.throws(()=>validateDecision({...decision,expiresAt:new Date(now+7*86400000+1).toISOString()},now),/seven/);
});
