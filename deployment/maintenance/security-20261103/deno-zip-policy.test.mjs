import test from 'node:test';import assert from 'node:assert/strict';
import {eligible,checkProof,verifyArchive} from './deno-zip-policy.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {digest} from '../sandbox-inventory/binding.mjs';
test('pinned ZIP review reads only authenticated source members and refuses drift',()=>{
 const commit='a'.repeat(40),name='deno-zip-policy.mjs';
 const bytes=execFileSync('tar',['-czf','-',`--transform=s,^,deno-${commit}/,`,'-C',fileURLToPath(new URL('.',import.meta.url)),name]);
 const sha=digest(readFileSync(new URL(name,import.meta.url)));
 const pins={commit,archiveSha256:digest(bytes),files:{[name]:sha}};
 verifyArchive(bytes,pins);
 assert.throws(()=>verifyArchive(bytes.subarray(1),pins),/archive changed/);
 for(const files of [{},{[name]:'0'.repeat(64)},{'missing.rs':sha},{'../x':sha}]){
  assert.throws(()=>verifyArchive(bytes,{...pins,files}));
 }
});
const hash='a'.repeat(64),now=Date.now(),binding={image:'fixture'},item={status:'needs-review',targetName:'grist/deno-2.9.7/Cargo.lock',artifact:`grist/deno-2.9.7/Cargo.lock@sha256:${hash}`,scope:'upstream-release-source-lock',type:'cargo',package:'zip',installed:'2.4.1',id:'CVE-2026-115905',severity:'CRITICAL'};
const proof={date:new Date(now).toISOString(),passed:true,configurationChecked:true,native:{passed:true,subcommand:'run'},binding,checks:['DNS','TCP','HTTP','PROCESS','FFI'].map(name=>({name,result:'NotCapable'}))};
test('only the exact reviewed package, advisory, source and scope qualify',()=>{
 assert(eligible(item,hash));assert(eligible({...item,id:'CVE-2026-115909',severity:'HIGH'},hash));
 for(const [key,value] of Object.entries({status:'confirmed',targetName:'other',artifact:'other',scope:'runtime-image',type:'npm',package:'unzip',installed:'2.4.2',id:'CVE-2026-115906',severity:'HIGH'}))assert(!eligible({...item,[key]:value},hash),key);
 assert(!eligible(item,'not-a-digest'));
});
test('stale, future, missing, permissive or wrong-subcommand proof fails closed',()=>{
 checkProof(proof,binding,now);
 for(const change of [{date:new Date(now-900001).toISOString()},{date:new Date(now+1).toISOString()},{passed:false},{configurationChecked:false},{native:{passed:true,subcommand:'upgrade'}},{binding:{}},{checks:proof.checks.slice(0,3)},{checks:proof.checks.map(x=>({...x,result:'Error'}))}])assert.throws(()=>checkProof({...proof,...change},binding,now));
});
