// Only disposable BuildKit records: never prune images, containers or volumes.
// Dry-run by default. Preserve recent builds and image-shared rollback layers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync, statfsSync, statSync} from 'node:fs';
import {cacheBytes,cacheSelection,checkCacheBatches,needsCacheReclaim} from './cleanup-selection.mjs';

const apply = process.argv.includes('--apply');
const recover = process.argv.includes('--recover');
const olderBuilds = process.argv.includes('--older-builds');
const pressureOnly = process.argv.includes('--pressure-only');
assert(!recover || (!olderBuilds && !pressureOnly), 'Recovery is a separate manual mode');
assert(process.argv.slice(2).every(arg => ['--apply', '--older-builds', '--pressure-only', '--recover'].includes(arg)),
  'Use --apply, --older-builds, --pressure-only or --recover');
const docker = args => execFileSync('docker', args, {encoding:'utf8', timeout:args[1]==='prune'?360000:120000, maxBuffer:8*1024*1024});
const free = () => {
  const s=statfsSync('/opt/utilibre'), bytes=s.bavail*s.bsize;
  assert(Number.isSafeInteger(bytes)&&bytes>=0,'Disk availability unknown');
  return bytes;
};
// Scheduled cleanup runs only when headroom falls below the reviewed reserve.
// It can reclaim BuildKit cache, but never images, volumes or application data.
const reachedTarget = () => (pressureOnly && !needsCacheReclaim(free())) || (recover && free() >= 100 * 1024**3);
if (reachedTarget()) {
  console.log(JSON.stringify({apply,pressureOnly,skipped:recover?'At least 100 GiB free':'At least 80 GiB free'}));
  process.exit(0);
}
const ids = args => [...new Set(docker(args).trim().split('\n').filter(Boolean))].sort();
// Only the local, single-node engine exposes a store we can bind to the
// disk under pressure. Refuse remote or ambiguous builders.
function context(){
  const local='/var/run/docker.sock';
  const endpoint=docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']).trim();
  assert(endpoint==='unix://'+local && (!process.env.DOCKER_HOST||process.env.DOCKER_HOST===endpoint));
  const builder=JSON.parse(docker(['buildx','inspect','--format','{{json .}}']));
  assert(builder.Driver==='docker' && builder.Nodes?.length===1 && builder.Nodes[0].Status==='running');
  const node=builder.Nodes[0];
  assert(node.Endpoint===endpoint || node.Endpoint===docker(['context','show']).trim());
  const owner=docker(['info','--format','{{.ID}}']).trim();
  const root=docker(['info','--format','{{.DockerRootDir}}']).trim();
  assert(root.startsWith('/') && root!=='/' && owner,'Store identity unavailable');
  const store=statSync(root,{bigint:true}),disk=statSync('/opt/utilibre',{bigint:true});
  assert(store.isDirectory() && store.dev===disk.dev && store.ino>0n && builder.Name && node.Name);
  return {owner,builder:JSON.stringify([builder.Name,node.Name,node.Endpoint]),
    store:JSON.stringify([root,String(store.ino)]),disk:String(disk.dev),complete:true};
}
const initial=context();
const records = (flags=[]) => docker(['buildx','du',...flags,'--format','{{json .}}'])
  .trim().split('\n').filter(Boolean).map(JSON.parse);
const rows=records();
// The explicit older-builds batch also releases obsolete cached build graphs.
// Keep shared records and retained images. No image prune runs.
// Keep recent builds, download/cache mounts, frontends and internal records.
const pressure=recover || (pressureOnly && !olderBuilds);
const hours=recover ? 24 : 72;
const plan=cacheSelection(rows,initial,{pressureOnly,recover,olderBuilds});
const {selected}=plan;
const report={at:new Date().toISOString(),apply,pressureOnly,recover,freeBytesBefore:free(),
  scope:olderBuilds?'Exact selected reclaimable regular/source.local BuildKit records last used >=7 days; no images/containers/volumes or original source trees':
    (recover?'':'Unshared regular cache >=50 MiB unused >=12 hours. ')+
      (pressure?`Immutable regular build records unused >=${hours} hours, excluding ancestors of retained records.`:''),
  records:selected.map(({ID,Size,LastUsedAt,Type,Shared})=>({id:ID,size:Size,lastUsed:LastUsedAt,type:Type,shared:Shared})),
  estimatedBytes:selected.reduce((sum,r)=>sum+cacheBytes(r.Size),0)};
console.log(JSON.stringify({apply,records:selected.length,estimatedGiB:report.estimatedBytes/1024**3,
  estimateIncludesSharedLayers:selected.some(r=>r.Shared),freeGiB:report.freeBytesBefore/1024**3}));
if(apply && selected.length) {
  const images=ids(['image','ls','-a','-q','--no-trunc']);
  const containers=ids(['ps','-a','-q','--no-trunc']);
  report.pruneSummary=[];
  function prune(filters) {
    const output=docker(['buildx','prune','--force',...filters]);
    report.pruneSummary.push(...output.trim().split('\n').filter(line=>/^Total:/.test(line)));
  }
  checkCacheBatches(plan,{reachedTarget,context,records,prune});
  const remaining=new Set(records().map(r=>r.ID));
  const planned=new Set(selected.map(r=>r.ID));
  report.removed=selected.filter(r=>!remaining.has(r.ID)).length;
  report.unplannedMissing=rows.filter(r=>!planned.has(r.ID) && !remaining.has(r.ID)).length;
  report.imagesPreserved=JSON.stringify(images)===JSON.stringify(ids(['image','ls','-a','-q','--no-trunc']));
  report.containersPreserved=JSON.stringify(containers)===JSON.stringify(ids(['ps','-a','-q','--no-trunc']));
  report.freeBytesAfter=free();
  report.netFreeBytesChange=report.freeBytesAfter-report.freeBytesBefore;
  const dir='/opt/utilibre/reports/disk-headroom-20261009';
  mkdirSync(dir,{recursive:true,mode:0o700});
  writeFileSync(`${dir}/${report.at.replace(/[:.]/g,'-')}.json`,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({freeGiBAfter:report.freeBytesAfter/1024**3,
    imagesPreserved:report.imagesPreserved,containersPreserved:report.containersPreserved,removed:report.removed,unplannedMissing:report.unplannedMissing,summary:report.pruneSummary}));
  assert(report.imagesPreserved && report.containersPreserved && report.unplannedMissing===0,'Resource inventory changed; inspect before further cleanup');
}
