// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Explicit, offline assessment of ONE prepared pair. Only the existing
// sandboxed adapter parses image archives. No tags, builds or deployment.
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,statfsSync,statSync,writeFileSync} from 'node:fs';
import {isDeepStrictEqual,parseArgs} from 'node:util';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {replayCurrent} from './busybox-replay.mjs';
import {packages} from './busybox-queue.mjs';
import {findingKey} from '../build-queue.mjs';

const adapter=fileURLToPath(new URL('../../../scripts/assess-repair-candidate.py',import.meta.url));
function command(tool,args,accepted=[0]){
 const result=spawnSync(tool,args,{timeout:240000,maxBuffer:16384,stdio:['ignore','pipe','pipe']});
 if(result.error||!accepted.includes(result.status))throw Error('command failed');
 return result.stdout.toString().trim();
}
function assess(...args){
 command('python3',['-B',adapter,...args],args[0]==='scan'?[0,2]:[0]);
}
// Docker can export compressed layers. Bound local export separately from
// the adapter's unchanged 1 GiB limit for the actual saved archive.
export function checkSize(bytes,kind){
 const limit=kind==='image'?2*1024**3:kind==='archive'?1024**3:0;
 if(!Number.isSafeInteger(bytes)||bytes<=0||bytes>limit)throw Error('unsupported size');
}
export function deltaSummary(pair,before,after,delta){
 if(!before.snapshotSha256||before.snapshotSha256!==after.snapshotSha256||
    !Number.isInteger(before.packages)||before.packages<=0||before.packages!==after.packages||
    delta.status!=='compared-not-approved'||delta.releaseApproval!==false||
    !Array.isArray(before.findings)||!Array.isArray(after.findings)||
    !Array.isArray(delta.newlyDetected)||!Array.isArray(delta.noLongerDetected)||
    delta.unchangedOccurrences+delta.noLongerDetected.length!==before.findings.length||
    delta.unchangedOccurrences+delta.newlyDetected.length!==after.findings.length)throw Error('incomplete evidence');
 const removed=delta.noLongerDetected.map(x=>findingKey(pair.image,x.VulnerabilityID,x.PkgName,x.InstalledVersion)).sort();
 const expected=removed.length===pair.records&&isDeepStrictEqual(removed,pair.keys)&&
  delta.noLongerDetected.every(x=>x.Type==='alpine'&&packages.includes(x.PkgName)&&x.InstalledVersion===pair.prior)&&
  !after.findings.some(x=>x.Type==='alpine'&&packages.includes(x.PkgName))&&!delta.newlyDetected.length;
 return {...pair,snapshotSha256:before.snapshotSha256,before:before.findings.length,after:after.findings.length,
  added:delta.newlyDetected.length,removed:delta.noLongerDetected.length,
  status:expected?'compared-not-approved':'unexpected-delta',approval:false};
}
let phase='input checks';
function run(){
 process.umask(0o077);
 const keys=['inventory','parent','snapshot','sandbox','output'];
 const {values:v}=parseArgs({options:Object.fromEntries(keys.map(k=>[k,{type:'string'}]))});
 if(!keys.every(k=>v[k])||!/^sha256:[a-f0-9]{64}$/.test(v.parent))throw Error('missing selection');
 const tmp=realpathSync(process.env.TMPDIR);
 if(!tmp.startsWith('/var/tmp/codex/')||tmp!==process.env.TMPDIR||
    !/^\/var\/lib\/utilibre-maintenance\/[A-Za-z0-9][A-Za-z0-9.-]*$/.test(v.output))throw Error('private directories required');
 const space=statfsSync(tmp);
 if(space.bavail*space.bsize<12*1024**3)throw Error('disk floor');
 phase='initial image replay';
 const pair=replayCurrent(v.inventory,v.parent).verified[0];
 if(!pair)throw Error('replay blocked');
 phase='private output creation';
 mkdirSync(v.output,{mode:0o700});
 const read=stage=>JSON.parse(readFileSync(v.output+'/'+stage+'/assessment.json','utf8'));
 for(const [stage,id] of [['old',pair.image],['new',pair.candidate]]){
  phase=stage+' image export';
  const dir=mkdtempSync(tmp+'/busybox-');
  try{
   const docker=(...args)=>command('docker',['--host','unix:///var/run/docker.sock',...args]);
   const size=Number(docker('image','inspect','--format','{{.Size}}',id));
   checkSize(size,'image');
   const file=dir+'/artifact.tar';
   docker('image','save','--output',file,id);
   phase=stage+' archive limit';
   checkSize(statSync(file).size,'archive');
   phase=stage+' sandboxed scan';
   assess('scan','--snapshot',v.snapshot,'--sandbox-binary',v.sandbox,'--context','refreshed',
    '--expected-type','image','--input',file,'--output',v.output+'/'+stage);
  }finally{rmSync(dir,{recursive:true,force:true});}
 }
 phase='matched comparison';
 assess('compare','--before',v.output+'/old/assessment.json','--after',v.output+'/new/assessment.json','--output',v.output+'/comparison');
 phase='final image replay';
 if(!isDeepStrictEqual(pair,replayCurrent(v.inventory,v.parent).verified[0]))throw Error('image drift');
 phase='evidence checks';
 const summary=deltaSummary(pair,read('old'),read('new'),read('comparison'));
 writeFileSync(v.output+'/pair.json',JSON.stringify(summary,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(summary));
 if(summary.status==='unexpected-delta')process.exitCode=2;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{run();}catch{console.error('Assessment blocked during '+phase+'. Check private inputs and assessment logs.');process.exitCode=1;}
}
