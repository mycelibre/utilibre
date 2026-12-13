// Preserve the original expiring Go-source reviews after the separately
// reviewed kernel-coverage extension to build-queue. No Go build path changes.
import fs from 'node:fs';import cp from 'node:child_process';import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateState,verifyReview} from '../security-20261109/superseded-go-condition.mjs';
import {validateBatch} from '../triage.mjs';
process.umask(0o077);
const root='/var/lib/utilibre-maintenance/',out=root+'security-20261126/retained-go/';
const canonical=root+'security-20261109/remaining-high/superseded-go-review.json';
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const digest=b=>createHash('sha256').update(b).digest('hex');const read=p=>JSON.parse(fs.readFileSync(p));
assert(!fs.existsSync(out));assert.equal(sha(canonical),'ffb742a9ad32a4f8b1e150ffbf177f83086be16b59f2ab17a4eee194bae2f7d5');
const previous=read(canonical),report=structuredClone(previous),scan=read(root+'security.json'),queue=read(root+'security-queue.json');
assert.equal(scan.status,'checked');assert.equal(queue.status,'current');assert.equal(scan.completedAt,queue.scanDate);
const changed=Object.keys(previous.guards).filter(p=>sha(p)!==previous.guards[p]);
assert.deepEqual(changed,['deployment/maintenance/build-queue.mjs']);
const old=cp.execFileSync('git',['show','HEAD:deployment/maintenance/build-queue.mjs'],{encoding:'utf8'});
assert.equal(digest(old),previous.guards[changed[0]]);
const current=fs.readFileSync(changed[0],'utf8');
const extension=current.slice(current.indexOf('export function kernelCoverageReport('),current.indexOf('export function findingsQueue('));
const reversed=current.replace("import {collectRunningKernel} from './running-kernel.mjs';\n",'').replace(extension,'')
 .replace(" const observed=JSON.parse(await readFile(directory+'/security.json','utf8'));\n let identity;try{identity=(await collectRunningKernel()).sha256;}catch{identity=null;}\n const report=kernelCoverageReport(observed,identity);",
 " const report=JSON.parse(await readFile(directory+'/security.json','utf8'));");
assert.equal(reversed,old,'Only the reviewed running-kernel extension is allowed');
const tests=root+'security-20261126/kernel-coverage/go-guard-tests-final.tap',tap=fs.readFileSync(tests,'utf8');
assert(/(?:#|ℹ) fail 0\b/.test(tap)&&!/(?:#|ℹ) (?:fail|cancelled|skipped) [1-9]/.test(tap));
for(const replacement of report.replacements){
 const image=scan.images.find(x=>x.id===replacement.imageId);assert.equal(image?.status,'checked');
 const modules=image.goModules.filter(m=>'/'+m.target.replace(/^\//,'')===replacement.binary);assert.equal(modules.length,1);
 assert.equal(modules[0].packages.find(p=>p.name==='golang.org/x/net')?.version,'v0.62.0');
 assert(!image.findings.some(f=>f.id==='CVE-2026-78661'&&f.package==='golang.org/x/net'));
}
report.guards[changed[0]]=sha(changed[0]);
for(const p of ['deployment/maintenance/running-kernel.mjs','deployment/maintenance/running-kernel.test.mjs','deployment/maintenance/security-20261126/review-retained-go.mjs'])report.guards[p]=sha(p);
const names=report.replacements.flatMap(r=>r.containers);
const inspect=()=>cp.execFileSync('docker',['inspect','--format','{"name":{{json .Name}},"image":{{json .Image}},"pid":{{.State.Pid}},"running":{{.State.Running}}}',...names],{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
const before=inspect(),states=new Map(before.split('\n').map(l=>{const r=JSON.parse(l);return[r.name.slice(1),r];}));
validateState(report,{hashFile:sha,runtime:(name,binary)=>{const s=states.get(name);assert(s?.running&&s.pid>0);return {image:s.image,binarySha256:sha('/proc/'+s.pid+'/root'+binary)};}});
assert.equal(inspect(),before);
const keys=new Set(previous.decisions.map(d=>d.key));assert.equal(keys.size,22);
assert.equal(queue.items.filter(x=>keys.has(x.key)).length,22);
report.decisions=previous.decisions.map(d=>{
 assert(Date.parse(d.expiresAt)>Date.now());return {...d,reason:'Retained the original archived x/net lock mitigation and original expiry after a reviewed kernel-only queue extension. Historical locks remain vulnerable and visible; their activation routes remain blocked. All original guard/lock hashes match except build-queue, whose only changes add separate running-kernel coverage and fail-closed boot identity. All 14 live repaired Go executable hashes/images and x/net 0.62.0 scan inventories match. Guard/triage regression tests pass; current condition checking remains mandatory. Exact prior report, reviewed guard diff and live binding evidence are retained in security-20261126/retained-go/. No new Go repair, waiver or expiry extension.'};
});
Object.assign(report,{date:new Date().toISOString(),scanDate:scan.completedAt,predecessorReviewSha256:sha(canonical),productionChanged:false,guardExtensionTestsSha256:sha(tests),originalExpiryPreserved:true});
fs.mkdirSync(out,{mode:0o700});fs.copyFileSync(canonical,out+'previous-review.json');fs.writeFileSync(out+'build-queue.before.mjs',old);fs.writeFileSync(out+'build-queue.after.mjs',current);
fs.writeFileSync(out+'evidence.json',JSON.stringify(report,null,2)+'\n');
const condition={kind:'superseded-go-v1',sha256:sha(out+'evidence.json')};
const batch={schemaVersion:1,scanDate:scan.completedAt,decisions:report.decisions.map(d=>({...d,condition}))};validateBatch(batch,queue);
fs.copyFileSync(out+'evidence.json',canonical+'.tmp');fs.renameSync(canonical+'.tmp',canonical);
try{assert.equal(verifyReview(condition.sha256).size,22);}catch(e){fs.copyFileSync(out+'previous-review.json',canonical+'.tmp');fs.renameSync(canonical+'.tmp',canonical);throw e;}
fs.writeFileSync(out+'decisions.json',JSON.stringify(batch,null,2)+'\n');
console.log('Prepared 22 condition-bound reviews with unchanged original expiry; 14 runtime binaries and every guarded Go build path verified.');
