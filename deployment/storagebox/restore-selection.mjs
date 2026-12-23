// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { basename, dirname, resolve } from 'node:path';
import { lstat, realpath } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { policy, sha } from './completion.mjs';
import { sources } from './backup-native.mjs';

export async function verifySelection(target, status, bytes, expected=sources) {
  const valid=ok=>{if(!ok)throw Error('Recovery selection mismatch');};
  valid(status.policy===policy && sha(bytes)===status.selectionHash);
  const plan=JSON.parse(bytes);
  valid(plan.bytes===status.bytes && plan.policy===policy);
  const ids=new Set(expected.map(s=>s.id));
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
  for(const file of paths){
    const path=target+file;
    valid(file.startsWith('/opt/utilibre/')&&resolve(file)===file&&await realpath(path)===path);
    const stat=await lstat(path);
    valid(stat.isFile()&&stat.uid===process.getuid()&&!(stat.mode&0o022));
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(path))hash.update(chunk);
    valid(hash.digest('hex')===plan.hashes[file]);
  }
  return {plan,paths};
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
