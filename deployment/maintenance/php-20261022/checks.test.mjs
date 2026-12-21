import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyInputs,verifyPackageDelta,sha256,scannerPackageVersion} from './checks.mjs';
const spec={base:'sha256:'+'a'.repeat(64),manager:'apk',origin:'php85',version:'8.5.12-r0'};
const bytes=Buffer.from('synthetic package fixture, not a native package');
const name='php85-8.5.12-r0.apk';
const lock={...spec,packageHashes:{[name]:sha256(bytes)}};
test('scanner normalization retains Debian and Alpine package release suffixes',()=>{
 assert.equal(scannerPackageVersion({Version:'8.4.27',Release:'1~deb13u1'}),'8.4.27-1~deb13u1');
 assert.equal(scannerPackageVersion({Version:'8.5.12-r0'}),'8.5.12-r0');
 assert.notEqual(scannerPackageVersion({Version:'8.4.27',Release:'1~deb13u2'}),'8.4.27-1~deb13u1');
});
test('identical recorded payload verifies repeatedly',()=>{for(let i=0;i<2;i++)verifyInputs(spec,lock,{[name]:bytes});});
test('unsupported image or version is rejected',()=>{
 assert.throws(()=>verifyInputs({...spec,base:'sha256:'+'b'.repeat(64)},lock,{[name]:bytes}));
 assert.throws(()=>verifyInputs({...spec,version:'8.5.11-r0'},lock,{[name]:bytes}));
});
test('changed, missing and extra package bytes are rejected',()=>{
 assert.throws(()=>verifyInputs(spec,lock,{[name]:Buffer.from('changed')}));
 assert.throws(()=>verifyInputs(spec,lock,{}));
 assert.throws(()=>verifyInputs(spec,lock,{[name]:bytes,'extra.apk':bytes}));
});
test('path escape and malformed hashes are rejected',()=>{
 assert.throws(()=>verifyInputs(spec,{...lock,packageHashes:{'../escape.apk':sha256(bytes)}},{'../escape.apk':bytes}));
 assert.throws(()=>verifyInputs(spec,{...lock,packageHashes:{[name]:'bad'}},{[name]:bytes}));
});
const before={php85:{origin:'php85',version:'8.5.11-r0'},'php85-fpm':{origin:'php85',version:'8.5.11-r0'},unrelated:{origin:'other',version:'1'}};
const selected=['php85','php85-fpm'];
const after={...before,...Object.fromEntries(selected.map(n=>[n,{...before[n],version:spec.version}]))};
test('only the complete PHP source-package family may change',()=>verifyPackageDelta(spec,before,after,selected));
test('missing PHP module, unrelated upgrade, removal or addition is rejected',()=>{
 assert.throws(()=>verifyPackageDelta(spec,before,after,['php85']));
 assert.throws(()=>verifyPackageDelta(spec,before,{...after,unrelated:{origin:'other',version:'2'}},selected));
 const removed={...after};delete removed.unrelated;assert.throws(()=>verifyPackageDelta(spec,before,removed,selected));
 assert.throws(()=>verifyPackageDelta(spec,before,{...after,new:{origin:'other',version:'1'}},selected));
});

import fs from 'node:fs';
import {reviewedTree,selectRefresh} from './checks.mjs';
import {specs} from './specs.mjs';

test('December PHP refresh selects exactly the three maintained images with locked package sets',()=>{
 const manifest=JSON.parse(fs.readFileSync(new URL('./inputs.20261221.json',import.meta.url)));
 const picked=selectRefresh(specs,manifest);
 assert.equal(picked.length,3);
 assert.equal(new Set(manifest.advisories).size,8);
 for(const s of picked){
  const files=manifest.inputs[s.key].packageHashes;
  assert.equal(Object.keys(files).length,{rssbridge:11,freshrss:14,wallabag:28}[s.key]);
  assert(Object.values(files).every(h=>/^[a-f0-9]{64}$/.test(h)));
  assert.notEqual(s.base,specs.find(p=>p.key===s.key).base);
 }
 const wrong=structuredClone(manifest);
 wrong.inputs.freshrss.version='8.4.28-1~deb13u1';
 assert.throws(()=>selectRefresh(specs,wrong));
 delete manifest.inputs.wallabag;
 assert.throws(()=>selectRefresh(specs,manifest));
});
test('reviewed PHP configuration changes compare both sides and reject unrelated application changes',()=>{
 const a='a'.repeat(64),b='b'.repeat(64),path='/etc/php84/php.ini';
 const delta={[path]:[a,b]},f=a+'  /app/index.php\n';
 const before=f+a+'  '+path+'\n',after=f+b+'  '+path+'\n';
 assert.equal(reviewedTree(before,delta,0),reviewedTree(after,delta,1));
 assert.notEqual(reviewedTree(after.replace(a,b),delta,1),reviewedTree(before,delta,0));
 for(const invalid of [f,before,after+f,'bogus\n'+after])assert.throws(()=>reviewedTree(invalid,delta,1));
 assert.throws(()=>reviewedTree(after,{'/app/index.php':[a,b]},1));
 assert.throws(()=>reviewedTree(f,{[path]:[null,b]},0));
});
test('only the two locked new ucf distribution copies can be absent before the refresh',()=>{
 const a='a'.repeat(64),b='b'.repeat(64),path='/etc/php/8.4/cli/php.ini.ucf-dist';
 const file=a+'  /etc/php/8.4/cli/php.ini\n',updated=file+b+'  '+path+'\n';
 const delta={[path]:[null,b]};
 assert.equal(reviewedTree(file,delta,0),reviewedTree(updated,delta,1));
 assert.throws(()=>reviewedTree(updated,delta,0));
 assert.throws(()=>reviewedTree(file,delta,1));
});
