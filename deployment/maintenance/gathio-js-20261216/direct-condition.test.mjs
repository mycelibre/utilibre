// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directBinding,verifyDirectReview} from './direct-condition.mjs';
const id='1'.repeat(64),image='sha256:'+'2'.repeat(64),net='3'.repeat(64);
const row={scope:'runtime-image',artifact:image,package:'mongodb',installed:'4.17.2',
 id:'CVE-2026-126837',containers:['utilibre-gathio-gathio-1'],key:'review-key'};
function docker(fields=[],internal=true){
 return (type,name,format)=>{
  assert.doesNotMatch(format,/Env|Mounts|Args/);
  if(type==='network')return net+' '+internal;
  return Object.assign([id,image,true,true,false,'/srv/gathio','1000:1000','utilibre-gathio_backend',net],fields).join('\n');
 };
}
test('only the reviewed immutable Gathio container and driver can inherit the conditional decision',()=>{
 const digest=directBinding(docker()).sha256;
 const keys=(rows,read=docker())=>verifyDirectReview(digest,rows,read);
 assert.deepEqual(keys([row]),['review-key']);
 assert.deepEqual(keys([row],docker({0:'4'.repeat(64)})),[]);
 assert.deepEqual(keys([row,row]),[]);
 for(const delta of [{installed:'5'},{package:'other'},{id:'different'},{artifact:'other'},
  {status:'not-rechecked'},{containers:[...row.containers,'another']}])assert.deepEqual(keys([{...row,...delta}]),[]);
});
test('a writable root, stopped service, extra network, missing or external backend blocks the review',()=>{
 for(const change of [{2:false},{3:false},{4:true},{8:net+' '+id},{8:''}])
  assert.throws(()=>directBinding(docker(change)));
 assert.throws(()=>directBinding(docker([],false)));
});
