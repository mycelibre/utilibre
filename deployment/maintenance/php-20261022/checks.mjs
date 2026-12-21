import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export const scannerPackageVersion=p=>p.Version+(p.Release?'-'+p.Release:'');

// Package names, bytes and versions are part of the input, never a request to
// resolve another release. Native package signature verification is separate.
export function verifyInputs(spec,lock,payloads){
 assert.equal(lock.base,spec.base,'Unsupported maintained image');
 assert.equal(lock.manager,spec.manager);assert.equal(lock.version,spec.version);
 const names=Object.keys(lock.packageHashes);
 assert(names.length>0&&names.length<=100,'Invalid package count');
 for(const n of names){
  assert(/^[a-zA-Z0-9_+%:~.-]+\.(apk|deb)$/.test(n)&&!n.startsWith('.'),'Unsafe package path');
  assert.match(lock.packageHashes[n],/^[a-f0-9]{64}$/);
 }
 assert.deepEqual(Object.keys(payloads).sort(),names.sort(),'Package set changed');
 for(const n of names)assert.equal(sha256(payloads[n]),lock.packageHashes[n],'Package bytes changed: '+n);
}

export function verifyPackageDelta(spec,before,after,selected){
 assert(selected.length>0&&new Set(selected).size===selected.length);
 assert.deepEqual(selected.slice().sort(),Object.keys(before).filter(n=>before[n].origin===spec.origin).sort(),'Incomplete PHP package selection');
 assert.deepEqual(Object.keys(after).sort(),Object.keys(before).sort(),'Package added/removed');
 for(const [name,p]of Object.entries(before))assert.deepEqual(after[name],selected.includes(name)?{...p,version:spec.version}:p,'Unexpected package change: '+name);
}

export const PHP_DECEMBER_OUTPUT='/var/lib/utilibre-maintenance/php-20261221';

export function scratchDirectory(purpose){
 const parent=fs.realpathSync(process.env.TMPDIR||'/var/tmp/codex');
 assert(parent.startsWith('/var/tmp/codex/'),'Set TMPDIR to a task directory under /var/tmp/codex');
 assert(['packages','rssbridge'].includes(purpose));
 return fs.mkdtempSync(parent+'/utilibre-php-'+purpose+'-');
}

export function selectRefresh(previous,manifest){
 assert.equal(manifest.schema,1);
 assert.deepEqual(Object.keys(manifest.inputs).sort(),['freshrss','rssbridge','wallabag']);
 const versions={freshrss:'8.4.29-1~deb13u1',rssbridge:'8.2.37-1~deb12u1',wallabag:'8.4.29-r0'};
 return Object.entries(manifest.inputs).map(([key,lock])=>{
  const prior=previous.find(s=>s.key===key);
  assert.equal(prior.manager,lock.manager);
  assert.equal(lock.version,versions[key]);
  assert.match(lock.base,/^sha256:[0-9a-f]{64}$/);
  return {...prior,base:lock.base,version:lock.version};
 });
}

// Both sides are pinned. Remove only the reviewed vendor deltas from the
// comparison hash. The rest of the application/config must be byte-identical.
export function reviewedTree(listing,changes,side){
 assert(side===0||side===1);
 const records=new Map();
 for(const line of listing.trimEnd().split('\n')){
  const match=/^([0-9a-f]{64})  (\/.+)$/.exec(line);
  assert(match&&!records.has(match[2]),'Malformed or duplicate file record');
  records.set(match[2],match[1]);
 }
 for(const [path,pair] of Object.entries(changes)){
  assert(/^\/etc\/(?:php84\/php\.ini|php\/8\.2\/(?:fpm|cli)\/php\.ini|php\/8\.4\/(?:apache2|cli)\/php\.ini\.ucf-dist|apache2\/mods-available\/php8\.4\.conf)$/.test(path));
  assert(Array.isArray(pair)&&pair.length===2&&pair[0]!==pair[1]);
  assert.match(pair[1],/^[a-f0-9]{64}$/);
  if(pair[0]===null)assert(path.endsWith('.ucf-dist'));
  else assert.match(pair[0],/^[a-f0-9]{64}$/);
  assert.equal(records.get(path)??null,pair[side],'Reviewed vendor file mismatch: '+path);
  records.delete(path);
 }
 assert(records.size>0);
 return sha256(JSON.stringify([...records].sort(([a],[b])=>a<b?-1:a>b?1:0)));
}
