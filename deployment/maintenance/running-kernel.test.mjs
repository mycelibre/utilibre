import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {kernelInventory} from './running-kernel.mjs';
import {findingsQueue,retainUnrechecked,kernelCoverageReport,findingKey,selinuxReviewKeys} from './build-queue.mjs';
import {applyDecisions,validateDecision} from './triage.mjs';
const older='Package: linux-image-6.12.117+deb13-cloud-amd64\nStatus: install ok installed\nArchitecture: amd64\nSource: linux-signed-amd64 (6.12.117+1)\nVersion: 6.12.117-1\nBuilt-Using: linux (= 6.12.117-1)\n';
const input={release:'6.12.117+deb13-cloud-amd64',version:'#1 SMP Debian 6.12.117-1 (2026-11-12)',bootId:'12345678-1234-1234-1234-123456789abc',osRelease:'ID=debian\nVERSION_ID="13"\n',configSha256:'a'.repeat(64),imageSha256:'b'.repeat(64)};
test('systemd review binds Debian low findings to one boot and a complete LSM list',()=>{
 const boot=kernelInventory(older,input).sha256;
 const modules='lockdown,capability,apparmor,bpf';
 const digest=s=>createHash('sha256').update('selinux-boot-v1\n'+boot+'\n'+s).digest('hex');
 const row={scope:'host-os',artifact:'host-dpkg',id:'CVE-2013-4392',type:'debian',severity:'LOW',
  package:'systemd',installed:'257.13-1',status:'needs-review'};
 const key=v=>findingKey(v.artifact,v.id,v.package,v.installed);
 row.key=key(row);
 const img={...row,scope:'runtime-image',artifact:'sha256:'+'1'.repeat(64),containers:['apps']};
 img.key=key(img);
 const rows=[row,img];
 assert.deepEqual(selinuxReviewKeys(digest(modules),rows,boot,modules+'\n'),[row.key,img.key]);
 for(const bad of ['',null,'apparmor','capability,','capability,selinux','capability,unknown stuff']){
  assert.deepEqual(selinuxReviewKeys(digest(bad),rows,boot,bad),[]);
 }
 for(const changed of [{status:'not-rechecked'},{package:'other'},{id:'CVE-2013-4393'},
  {scope:'source-lock'},{severity:'HIGH'},{type:'rpm'},{artifact:'other'}]){
  const v={...row,...changed};
  assert.deepEqual(selinuxReviewKeys(digest(modules),[{...v,key:key(v)}],boot,modules),[]);
 }
 const next=kernelInventory(older,{...input,bootId:'87654321-1234-1234-1234-123456789abc'}).sha256;
 assert.deepEqual(selinuxReviewKeys(digest(modules),rows,next,modules),[]);
 assert.deepEqual(selinuxReviewKeys(digest(modules),rows,boot,'capability,apparmor'),[]);
 const now=Date.now();
 const decision=validateDecision({key:img.key,reason:'SELinux not present on this reviewed boot.',
  status:'not-affected',condition:{kind:'selinux-boot-v1',sha256:digest(modules)},
  expiresAt:new Date(now+60000).toISOString()},now);
 assert.throws(()=>validateDecision({...decision,status:'accepted-risk'},now));
 assert.equal(applyDecisions([img],[decision],now)[0].status,'needs-review');
 const checks=new Set([digest(modules)+':'+img.key]);
 assert.equal(applyDecisions([img],[decision],now,checks)[0].status,'not-affected');
 assert.equal(applyDecisions([img],[decision],now+60000,checks)[0].status,'needs-review');
});
test('new installed image and headers cannot replace booted source attribution',()=>{
 const newer=older.replaceAll('117','118');
 const status=older+'\n'+newer+'\nPackage: linux-libc-dev\nVersion: 6.12.118-1\nStatus: install ok installed\n';
 const r=kernelInventory(status,input);
 assert.equal(r.binding.sourceVersion,'6.12.117-1');assert.equal(r.binding.signingSource,'linux-signed-amd64 (6.12.117+1)');
 assert.equal(r.sbom.components[1].name,'linux-image-'+input.release);
 assert.equal(r.sbom.components[1].properties[0].value,'linux');
 assert.equal(r.sbom.components[1].version,'6.12.117-1');
});
test('unknown build, missing signed-source mapping, absent package and wrong OS fail closed',()=>{
 for(const bad of [older.replace('Built-Using: linux (= 6.12.117-1)',''),older.replace('linux (= 6.12.117-1)','linux (= 6.12.118-1)'),older.replace('install ok installed','deinstall ok config-files'),older.replace('amd64\nSource','arm64\nSource'),older+'\n'+older])assert.throws(()=>kernelInventory(bad,input));
 assert.throws(()=>kernelInventory(older,{...input,version:'#1 Custom build'}));
 assert.throws(()=>kernelInventory(older,{...input,osRelease:'ID=ubuntu\nVERSION_ID="24.04"'}));
});
test('kernel decisions reopen on a new boot or changed boot image',()=>{
 const a=kernelInventory(older,input).sha256;
 assert.notEqual(kernelInventory(older,{...input,bootId:'22345678-1234-1234-1234-123456789abc'}).sha256,a);
 assert.notEqual(kernelInventory(older,{...input,imageSha256:'c'.repeat(64)}).sha256,a);
});
test('failed kernel coverage preserves prior active-kernel findings despite checked dpkg',()=>{
 const source={name:'host-running-kernel',scope:'host-running-kernel',sha256:'a'.repeat(64),status:'checked',findings:[{id:'CVE-test',package:'linux-image-test',installed:'1',severity:'HIGH'}]};
 const prior=findingsQueue({status:'checked',sources:[source]});
 const incomplete={status:'incomplete',host:{status:'checked'},sources:[{name:source.name,scope:source.scope,status:'failed'}]};
 assert.equal(retainUnrechecked(findingsQueue(incomplete,prior),incomplete,prior)[0].status,'not-rechecked');
});
test('a reboot immediately makes the queue incomplete and invalidates old kernel clearance',()=>{
 const source={name:'host-running-kernel',scope:'host-running-kernel',sha256:'a'.repeat(64),status:'checked',findings:[{id:'CVE-test',package:'linux-image-test',installed:'1',severity:'HIGH'}]};
 const report={status:'checked',sources:[source],host:{status:'checked'}};
 assert.equal(kernelCoverageReport(report,source.sha256),report);
 for(const identity of [null,'b'.repeat(64)]){
  const effective=kernelCoverageReport(report,identity);assert.equal(effective.status,'incomplete');
  const prior=findingsQueue(report);const next=retainUnrechecked(findingsQueue(effective,prior),effective,prior);
  assert.equal(next[0].status,'not-rechecked');assert.equal(report.status,'checked');assert.equal(report.sources[0],source);
 }
 assert.equal(kernelCoverageReport({status:'checked',sources:[]},source.sha256).status,'incomplete');
});
