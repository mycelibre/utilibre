// Only disposable BuildKit records: never prune images, containers or volumes.
// Dry-run by default. Preserve recent builds and image-shared rollback layers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync, statfsSync} from 'node:fs';
import {disposableCache,needsCacheReclaim,pressurePlan,pressureFilters,verifyPressurePreview} from './cleanup-selection.mjs';

const apply = process.argv.includes('--apply');
const recover = process.argv.includes('--recover');
const olderBuilds = process.argv.includes('--older-builds');
const pressureOnly = process.argv.includes('--pressure-only');
assert(!recover || (!olderBuilds && !pressureOnly), 'Recovery is a separate manual mode');
assert(process.argv.slice(2).every(arg => ['--apply', '--older-builds', '--pressure-only', '--recover'].includes(arg)),
  'Use --apply, --older-builds, --pressure-only or --recover');
const docker = args => execFileSync('docker', args, {encoding:'utf8', timeout:args[1]==='prune'?360000:120000, maxBuffer:8*1024*1024});
const free = () => { const s=statfsSync('/opt/utilibre'); return s.bavail*s.bsize; };
// Scheduled cleanup runs only when headroom falls below the reviewed reserve.
// It can reclaim BuildKit cache, but never images, volumes or application data.
const reachedTarget = () => (pressureOnly && !needsCacheReclaim(free())) || (recover && free() >= 100 * 1024**3);
if (reachedTarget()) {
  console.log(JSON.stringify({apply,pressureOnly,skipped:recover?'At least 100 GiB free':'At least 80 GiB free'}));
  process.exit(0);
}
const ids = args => [...new Set(docker(args).trim().split('\n').filter(Boolean))].sort();
const bytes = value => {
  const match=value.match(/^([\d.]+)(B|kB|MB|GB|TB)$/);
  return match ? Number(match[1])*({B:1,kB:1e3,MB:1e6,GB:1e9,TB:1e12}[match[2]]) : 0;
};
const records = (flags=[]) => docker(['buildx','du',...flags,'--format','{{json .}}'])
  .trim().split('\n').filter(Boolean).map(JSON.parse);
const rows=records();
// The explicit older-builds batch also releases obsolete cached build graphs.
// Shared image layers stay referenced by retained images; no image prune runs.
// Keep recent builds, download/cache mounts, frontends and internal records.
const pressure=recover || (pressureOnly && !olderBuilds);
const hours=recover ? 24 : 72;
const graph=pressure ? pressurePlan(rows,hours) : [];
const graphIds=new Set(graph.map(row=>row.ID));
const additional=rows.filter(r=>!recover && disposableCache(r,olderBuilds,bytes(r.Size)) && !graphIds.has(r.ID));
const selected=[...graph,...additional];
for(const row of selected) assert.match(row.ID,/^[a-z0-9]{20,32}$/);
const report={at:new Date().toISOString(),apply,pressureOnly,recover,freeBytesBefore:free(),
  scope:olderBuilds?'Exact selected reclaimable regular/source.local BuildKit records last used >=7 days; no images/containers/volumes or original source trees':
    (recover?'':'Unshared regular cache >=50 MiB unused >=12 hours. ')+
      (pressure?`Immutable regular build records unused >=${hours} hours, excluding ancestors of retained records.`:''),
  records:selected.map(({ID,Size,LastUsedAt,Type,Shared})=>({id:ID,size:Size,lastUsed:LastUsedAt,type:Type,shared:Shared})),
  estimatedBytes:selected.reduce((sum,r)=>sum+bytes(r.Size),0)};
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
  for (let offset=0;offset<graph.length && !reachedTarget();offset+=2000) {
    const part=graph.slice(offset,offset+2000);
    const filters=pressureFilters(part,hours);
    // Recheck age, identity and usage immediately before pruning. Using
    // "until" during removal would stop at freshly released parent records.
    const preview=records(['--filter',`until=${hours}h`,...filters]);
    verifyPressurePreview(part,preview,hours);
    // --all allows shared BuildKit records. Only exact immutable regular
    // records pass the preview. Docker retains images and active builds.
    prune(['--all',...filters]);
  }
  for (let offset=0;offset<additional.length && !reachedTarget();offset+=2000) {
    const part=additional.slice(offset,offset+2000);
    prune(['--filter',olderBuilds?'until=168h':'until=12h',
      '--filter',`id~=^(${part.map(r=>r.ID).join('|')})$`,
      ...(olderBuilds?['--min-free-space',String(30*1024**3)]:[])]);
  }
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
