// Pure selection rules shared by the existing operator-only cleanup commands.
export function oldEnough(value, hours) {
  const match = /^(\d+) (hours?|days?|weeks?|months?) ago$/.exec(value || '');
  if (!match || !Number.isSafeInteger(Number(match[1]))) return false;
  const unit = match[2].replace(/s$/, '');
  return Number(match[1]) * { hour: 1, day: 24, week: 168, month: 672 }[unit] >= hours;
}

export function retirableDangling(image, protectedIds, now = Date.now()) {
  return /^sha256:[a-f0-9]{64}$/.test(image.Id || '') && !protectedIds.has(image.Id) &&
    (image.RepoTags === null || Array.isArray(image.RepoTags) && !image.RepoTags.length) &&
    (image.RepoDigests === null || Array.isArray(image.RepoDigests) && !image.RepoDigests.length) &&
    now - Date.parse(image.Created) > 7 * 86400000;
}

export function disposableCache(row, olderBuilds, sizeBytes) {
  return row.Reclaimable === true && oldEnough(row.LastUsedAt, olderBuilds ? 168 : 12) &&
    (olderBuilds ? ['regular', 'source.local'].includes(row.Type) :
      row.Shared === false && row.Type === 'regular' && sizeBytes >= 50 * 1024 ** 2);
}

export function needsCacheReclaim(freeBytes) {
  return Number.isSafeInteger(freeBytes) && freeBytes >= 0 && freeBytes < 80 * 1024 ** 3;
}

// BuildKit refreshes parent usage times as children are removed. Establish
// age on the intact graph and keep all ancestors of anything we are keeping.
export function pressureCache(row, hours = 72) {
  return [24,72].includes(hours) && row.Type === 'regular' && row.Reclaimable === true &&
    row.Mutable === false && typeof row.Shared === 'boolean' && oldEnough(row.LastUsedAt, hours);
}

export function pressurePlan(rows, hours) {
  const index = new Map(rows.map(r => [r.ID, r]));
  if (index.size !== rows.length || rows.some(r => !/^[a-z0-9]{20,32}$/.test(r.ID) ||
    !Number.isSafeInteger(r.UsageCount) || r.UsageCount < 0 ||
    (r.Parents !== null && (!Array.isArray(r.Parents) || r.Parents.some(id => !index.has(id)))))) {
    throw Error('Incomplete BuildKit graph');
  }
  const keep = new Set(rows.filter(r => !pressureCache(r, hours)).map(r => r.ID));
  // Set iteration visits newly appended parents, including shared base layers.
  for (const id of keep) for (const parent of index.get(id).Parents ?? []) keep.add(parent);
  return rows.filter(r => !keep.has(r.ID));
}

export function pressureFilters(records, hours = 72) {
  const ids = new Set(records.map(r => r.ID));
  if (!ids.size || ids.size > 2000 || ids.size !== records.length ||
    records.some(r => !pressureCache(r, hours) || !/^[a-z0-9]{20,32}$/.test(r.ID))) {
    throw Error('Invalid build cache selection');
  }
  return ['--filter', `id~=^(${[...ids].join('|')})$`, '--filter', 'type=regular'];
}

export function verifyPressurePreview(planned, preview, hours = 72) {
  pressureFilters(planned, hours);
  pressureFilters(preview, hours);
  const items = new Map(planned.map(r => [r.ID, r]));
  if (preview.length !== items.size || preview.some(r => {
    const old = items.get(r.ID);
    return !old || old.UsageCount !== r.UsageCount || old.CreatedAt !== r.CreatedAt ||
      old.Shared !== r.Shared || JSON.stringify(old.Parents) !== JSON.stringify(r.Parents);
  })) throw Error('BuildKit preview changed. Rerun the selection before pruning.');
}

// Keep the graph intact across both filters. A record omitted from the
// pressure plan may be a dependency, even if it is independently old enough.
function leavesFirst(rows) {
  pressurePlan(rows,72); // validate IDs, parent membership and usage counts
  const children=new Map(rows.map(row=>[row.ID,0]));
  const index=new Map(rows.map(row=>[row.ID,row]));
  for(const row of rows) {
    if(new Set(row.Parents).size!==(row.Parents?.length??0))throw Error('Duplicate parent');
    for(const id of row.Parents??[])children.set(id,children.get(id)+1);
  }
  const leaves=rows.filter(row=>children.get(row.ID)===0);
  for(const row of leaves)for(const id of row.Parents??[]){
    children.set(id,children.get(id)-1);
    if(children.get(id)===0)leaves.push(index.get(id));
  }
  if(leaves.length!==rows.length)throw Error('Circular cache graph');
  return leaves;
}

export function cacheBytes(size) {
  const match=/^(\d+(?:\.\d+)?)(B|kB|MB|GB|TB)$/.exec(size);
  const bytes=match?Number(match[1])*({B:1,kB:1e3,MB:1e6,GB:1e9,TB:1e12}[match[2]]):0;
  return Number.isFinite(bytes)?bytes:0;
}

function cacheContext(context){
  for(const key of ['owner','builder','store','disk'])
    if(typeof context?.[key]!=='string'||!context[key].trim())throw Error('Incomplete cache identity');
  if(context.complete!==true)throw Error('Incomplete cache inventory');
}
function closure(rows,eligible){
  const keep=new Set();
  for(const row of rows)if(!eligible(row)||keep.has(row.ID)){
    keep.add(row.ID);
    for(const id of row.Parents??[])keep.add(id);
  }
  return rows.filter(r=>!keep.has(r.ID));
}
export function cacheSelection(rows,context,{recover=false,pressureOnly=false,olderBuilds=false}={}){
  cacheContext(context);
  if(![recover,pressureOnly,olderBuilds].every(v=>typeof v==='boolean'))throw Error('Invalid cache mode');
  if(recover&&(olderBuilds||pressureOnly))throw Error('Separate recovery mode required');
  const ordered=leavesFirst(rows);
  // The engine can keep an image reference without exposing all consumers.
  // Never infer that shared records are unused from age or size alone.
  const inactive=r=>r.Mutable===false && r.Shared===false && cacheBytes(r.Size)>0 &&
    typeof r.CreatedAt==='string' && Number.isFinite(Date.parse(r.CreatedAt)) &&
    (r.Consumers===undefined || Array.isArray(r.Consumers)&&!r.Consumers.length) &&
    (r.Owner===undefined || r.Owner===context.owner);
  const hours=recover?24:72;
  const graph=recover||pressureOnly&&!olderBuilds ?
    closure(ordered,r=>inactive(r)&&pressureCache(r,hours)) : [];
  const first=new Set(graph.map(r=>r.ID));
  const additional=recover?[]:closure(ordered.filter(r=>!first.has(r.ID)),r=>
    inactive(r)&&disposableCache(r,olderBuilds,cacheBytes(r.Size)));
  const batches=[];
  for(const list of [graph,additional])for(let i=0;i<list.length;i+=2000){
    const part=list.slice(i,i+2000);
    const filters=list===graph?pressureFilters(part,hours):
      ['--filter','id~=^('+part.map(r=>r.ID).join('|')+')$'];
    const until=['--filter','until='+(list===graph?hours:olderBuilds?168:12)+'h'];
    batches.push({part,preview:[...until,...filters],prune:list===graph?['--all',...until,...filters]:
      [...until,...filters,...(olderBuilds?['--min-free-space',String(30*1024**3)]:[])]});
  }
  return structuredClone({context,rows,options:{recover,pressureOnly,olderBuilds},batches,selected:[...graph,...additional]});
}

function exactRows(expected,actual){
  if(!Array.isArray(actual)||expected.length!==actual.length)throw Error('Cache inventory changed');
  const index=new Map(actual.map(r=>[r.ID,r]));
  for(const row of expected){
    const seen=index.get(row.ID);
    if(!seen||['Type','UsageCount','CreatedAt','Shared','Mutable','Reclaimable','Size','LastUsedAt','Owner',
        'Parents','Consumers'].some(k=>JSON.stringify(row[k])!==JSON.stringify(seen[k])))
      throw Error('Cache preview changed');
  }
}

// The caller supplies the only transport. Re-reading the entire graph also
// detects a new consumer outside the filtered preview. Stop on partial work.
export function checkCacheBatches(plan,{reachedTarget,context,records,prune}){
  const approved=cacheSelection(plan.rows,plan.context,plan.options);
  if(JSON.stringify(plan.batches)!==JSON.stringify(approved.batches)||
     JSON.stringify(plan.selected)!==JSON.stringify(approved.selected))throw Error('Cache plan changed');
  let remaining=approved.rows;
  const check=()=>{
    const seen=context();
    cacheContext(seen);
    if(['owner','store','disk','builder'].some(k=>approved.context[k]!==seen[k]))throw Error('Cache identity changed');
  };
  const stop=()=>{
    const reached=reachedTarget();
    if(typeof reached!=='boolean')throw Error('Unknown space reserve');
    return reached;
  };
  for(const {part,preview,prune:filters} of approved.batches){
    check();
    if(stop())break;
    exactRows(remaining,records());
    exactRows(part,records(preview));
    exactRows(remaining,records());
    check();
    if(stop())break;
    prune([...filters]);
    const done=new Set(part.map(r=>r.ID));
    remaining=remaining.filter(r=>!done.has(r.ID));
    exactRows(remaining,records());
  }
}
