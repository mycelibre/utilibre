// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { basename, dirname, resolve } from 'node:path';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { completion, policy, requiredPayload, sha } from './completion.mjs';
import { parseManifest, sources } from './backup-native.mjs';

export async function verifySelection(target, status, bytes, expected=sources) {
  const valid=ok=>{if(!ok)throw Error('Recovery selection mismatch');};
  valid(status.policy===policy && sha(bytes)===status.selectionHash);
  const plan=JSON.parse(bytes);
  valid(Number.isSafeInteger(plan.bytes) && plan.bytes>0 && plan.bytes===status.bytes && plan.policy===policy);
  const ids=new Set(expected.map(s=>s.id));
  valid(ids.size>0 && ids.size===expected.length);
  const paths=[];
  for(const scope of plan.snapshots){
    const spec=expected.find(s=>s.id===scope.id);
    valid(spec&&ids.delete(scope.id)&&dirname(scope.directory)===spec.root&&spec.pattern.test(basename(scope.directory)));
    valid(scope.files.includes(scope.directory+'/'+spec.marker));
    for(const file of scope.files){
      valid(file.startsWith(scope.directory+'/'));
      paths.push(file);
    }
  }
  valid(ids.size===0);
  const keys=['/opt/utilibre/pack-backup-key/private.pem','/opt/utilibre/pack-backup-key/certificate.pem'];
  valid(JSON.stringify(plan.keyFiles)===JSON.stringify(keys));
  paths.push(...keys);
  valid(new Set(paths).size===paths.length&&Object.keys(plan.hashes).length===paths.length);
  // The trusted digest covers the pre-upload inventory. Reject unexpected
  // files and directories too, before any application sees the download.
  const allowed=new Set(paths.map(file=>target+file));
  if(status.report)allowed.add(target+status.report+'/selection.json');
  valid(target!=='/' && resolve(target)===target && await realpath(target)===target);
  const parents=new Set();
  for(const file of allowed){
    valid(resolve(file)===file && file.startsWith(target+'/'));
    for(let dir=dirname(file);dir!==target;dir=dirname(dir))parents.add(dir);
  }
  async function walk(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const path=dir+'/'+entry.name;
      if(entry.isDirectory()){valid(parents.has(path));await walk(path);}
      else valid(entry.isFile()&&allowed.delete(path));
    }
  }
  await walk(target);
  valid(allowed.size===0);
  if(plan.metadata!==undefined)valid(Object.keys(plan.metadata).length===paths.length);
  const sizes=new Map();
  for(const file of paths){
    const path=target+file;
    valid(file.startsWith('/opt/utilibre/')&&resolve(file)===file&&await realpath(path)===path);
    const stat=await lstat(path);
    valid(stat.isFile()&&stat.nlink===1&&stat.uid===process.getuid()&&!(stat.mode&0o022));
    if(plan.metadata!==undefined)valid(plan.metadata[file]?.bytes===stat.size &&
      plan.metadata[file]?.mode===(stat.mode & 0o7777));
    sizes.set(file,stat.size);
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(path))hash.update(chunk);
    valid(hash.digest('hex')===plan.hashes[file]);
  }
  // Check each native generation against its own producer contract.
  // The selector counts the manifest and payload, excluding completion
  // receipts and the separately protected keys.
  let total=0;
  for(const scope of plan.snapshots){
    const spec=expected.find(s=>s.id===scope.id);
    const dir=scope.directory, marker=dir+'/'+spec.marker;
    valid(['SHA256SUMS','SHA256.json','manifest.json'].includes(spec.marker));
    valid(sizes.get(marker)>0 && sizes.get(marker)<=1024*1024);
    const text=await readFile(target+marker,'utf8');
    valid(scope.manifest===sha(text) && scope.manifest===plan.hashes[marker]);
    const entries=parseManifest(spec.marker,text);
    const extra=completion(spec,target+dir,text,entries,Date.now());
    const members=new Set([marker,...extra.map(path=>path.slice(target.length))]);
    if(spec.complete)members.add(dir+'/COMPLETE');
    let subtotal=sizes.get(marker);
    for(const [name,hash] of entries){
      const path=dir+'/'+name;
      valid(!members.has(path) && sizes.has(path) && plan.hashes[path]===hash);
      valid(!requiredPayload(scope.id,name) || sizes.get(path)>0);
      members.add(path);
      subtotal+=sizes.get(path);
    }
    valid(scope.bytes===subtotal && members.size===scope.files.length && scope.files.every(p=>members.has(p)));
    total+=subtotal;
  }
  valid(total===plan.bytes);
  return {plan,paths,metadataMatched:plan.metadata===undefined?null:true};
}

// Successful byte verification alone cannot attest to disposal. Component
// times are the native recovery points, independent of the upload clock.
export async function finishDrill(plan, started, removeDownload, clock=Date.now) {
  const times = plan.snapshots.map(s=>Date.parse(s.completedAt));
  await removeDownload();
  const end = clock();
  if (!times.length || !Number.isFinite(end-started) || end<started ||
      times.some(time=>!Number.isFinite(time)||time>end)) throw Error('Invalid recovery clock');
  return {
    date:new Date(end).toISOString(), elapsedMs:end-started,
    newestPoint:new Date(Math.max(...times)).toISOString(),
    oldestComponent:new Date(Math.min(...times)).toISOString(),
    temporaryDownloadedCopiesRemoved:true,
  };
}

// Compare an independently retained selection with observations from one
// retrieval. Never use a document from the retrieved tree as both inputs.
export function compareReadback(expected, observed) {
  if (!expected || !observed) return 'unknown';
  const complete = value => typeof value === 'string' && value.trim().length > 0;
  const relative = name => /^[a-zA-Z0-9_./-]+$/.test(name) &&
    name.split('/').every(part=>part && part!=='.' && part!=='..');
  let unknown = false;
  for (const field of ['destination','snapshot','selectionHash','attempt']) {
    if (!complete(expected[field]) || observed[field] == null) unknown = true;
    else if (expected[field] !== observed[field]) return 'fail';
  }
  for (const field of ['trusted','acknowledged','independent','previousAvailable']) {
    if (observed[field] == null) unknown = true;
    else if (observed[field] !== true) return 'fail';
  }
  if (observed.latest == null) unknown = true;
  else if (observed.latest !== 'passed') return 'fail';
  if (expected.files==null || observed.files==null) return 'unknown';
  const index = files => {
    const rows = new Map();
    if (!Array.isArray(files) || !files.length) return null;
    const editions = new Map();
    for (const file of files) {
      const {source,generation,name,bytes,mode,hash} = file ?? {};
      if (editions.has(source) && editions.get(source) !== generation) return null;
      editions.set(source,generation);
      if (![source,generation,name].every(complete) || !relative(name) ||
          !Number.isSafeInteger(bytes) || bytes < 0 || (!bytes && requiredPayload(source,name)) ||
          !Number.isInteger(mode) || mode < 0 || mode > 0o777 || (mode & 0o022) ||
          typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) return null;
      const key = JSON.stringify([source,name]);
      if (rows.has(key)) return null;
      rows.set(key, JSON.stringify([generation,bytes,mode,hash]));
    }
    return rows;
  };
  if (Array.isArray(expected.files) && expected.files.some(f=>f?.required && !f.bytes)) return 'fail';
  const wanted = index(expected.files), found = index(observed.files);
  if (!wanted || !found || wanted.size !== found.size ||
      [...wanted].some(([name,value]) => found.get(name) !== value)) return 'fail';
  return unknown ? 'unknown' : 'pass';
}
