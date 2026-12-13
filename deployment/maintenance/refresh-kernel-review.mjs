// Add a fresh booted-kernel scan without changing image/source freshness.
import fs from 'node:fs';
import path from 'node:path';
import cp from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {scanRunningKernel,collectRunningKernel} from './running-kernel.mjs';
import {summarize} from './security-review.mjs';
const root='/var/lib/utilibre-maintenance',cache='/var/cache/utilibre-security';
const binary='/opt/utilibre/maintenance/bin/trivy';
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p));
async function largeSha(p){const h=createHash('sha256');for await(const b of fs.createReadStream(p))h.update(b);return h.digest('hex');}
export function overlayKernel(before,kernel){
 assert.equal(before.status,'checked');assert.equal(kernel.status,'checked');
 assert.equal(kernel.name,'host-running-kernel');assert.equal(kernel.scope,'host-running-kernel');
 assert.equal(kernel.packages,1);assert.equal(kernel.os?.inventory,'present');
 assert(Number.isFinite(Date.parse(kernel.scannedAt))&&Date.parse(kernel.scannedAt)>=Date.parse(before.completedAt));
 assert.equal(kernel.database.updatedAt,before.database.updatedAt);
 return {...before,sources:[...(before.sources||[]).filter(x=>x.scope!=='host-running-kernel'),kernel],kernelRefreshedAt:kernel.scannedAt};
}
export async function run([out,...extra]=process.argv.slice(2)){
 process.umask(0o077);assert(path.isAbsolute(out)&&!extra.length);assert(!fs.existsSync(out));fs.mkdirSync(out,{mode:0o700});
 const live=root+'/security.json',before=read(live),beforeSha256=sha(live);assert.equal(before.status,'checked');
 fs.copyFileSync(live,out+'/security.before.json');
 const metadata=read(cache+'/db/metadata.json');assert.equal(metadata.UpdatedAt,before.database.updatedAt);
 assert(Date.now()-Date.parse(metadata.UpdatedAt)<48*3600000);
 const databaseSha256=await largeSha(cache+'/db/trivy.db'),scannerSha256=sha(binary);
 const command=async(program,args,timeout)=>{
  try{return cp.execFileSync('unshare',['--net','--',program,...args],{timeout,maxBuffer:1024**2,encoding:'utf8',
   env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C.UTF-8',TRIVY_DISABLE_TELEMETRY:'true',TRIVY_SKIP_VERSION_CHECK:'true',GOMAXPROCS:'2',GOMEMLIMIT:'1GiB'}});}
  catch(e){fs.writeFileSync(out+'/error.log',String(e.stderr||e.message).slice(0,64000));throw Error('Kernel scan failed; private evidence retained, live reports unchanged');}
 };
 const kernel={...await scanRunningKernel({command,binary,cache,directory:out,summarize}),
  evidenceDirectory:out,database:{updatedAt:metadata.UpdatedAt,sha256:databaseSha256},scannerSha256};
 assert.equal(await largeSha(cache+'/db/trivy.db'),databaseSha256);assert.equal(sha(binary),scannerSha256);
 fs.writeFileSync(out+'/kernel.json',JSON.stringify(kernel,null,2)+'\n',{flag:'wx'});
 assert.equal(sha(live),beforeSha256,'Concurrent fleet scan changed');
 assert.equal((await collectRunningKernel()).sha256,kernel.sha256);
 const next=overlayKernel(before,kernel);
 fs.writeFileSync(live+'.tmp',JSON.stringify(next,null,2)+'\n',{mode:0o600});fs.renameSync(live+'.tmp',live);
 const {run:rebuild}=await import('./build-queue.mjs');await rebuild();
 fs.writeFileSync(out+'/publication.json',JSON.stringify({date:new Date().toISOString(),beforeSha256,afterSha256:sha(live),
  fleetCompletedAtUnchanged:next.completedAt,kernelSha256:sha(out+'/kernel.json'),rawSha256:sha(out+'/running-kernel.raw.json'),
  bootId:kernel.binding.bootId,release:kernel.binding.release,counts:kernel.counts},null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({published:true,release:kernel.binding.release,counts:kernel.counts,fleetCompletedAt:next.completedAt}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error(e.message);process.exitCode=1;});
