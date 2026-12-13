#!/usr/bin/env node
// Report repeated script names and fail when two tracked files are byte-for-byte
// identical. Unique per-service forks are accepted debt; accidental copies are not.
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const check=process.argv.includes('--check');
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const extensions=/\.(?:mjs|cjs|js|ts|py|sh)$/;
const files=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024})
 .split('\0').filter(file=>file&&extensions.test(file));

const groups=new Map();
for(const file of files){
 const name=path.basename(file);
 if(!groups.has(name))groups.set(name,[]);
 groups.get(name).push(file);
}

const duplicates=[];
const clusters=[];
for(const [name,members] of groups){
 if(members.length<2)continue;
 const hashes=new Map();
 for(const file of members){
  const digest=createHash('sha256').update(await readFile(path.join(root,file))).digest('hex');
  if(!hashes.has(digest))hashes.set(digest,[]);
  hashes.get(digest).push(file);
 }
 const identical=[...hashes.values()].filter(cluster=>cluster.length>1);
 for(const cluster of identical)duplicates.push({name,files:cluster});
 clusters.push({name,count:members.length,identical:identical.length});
}

clusters.sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
console.log('Largest repeated script names:');
for(const cluster of clusters.slice(0,12)){
 const note=cluster.identical?` (${cluster.identical} identical cluster(s))`:'';
 console.log(`  ${cluster.name}: ${cluster.count} copies${note}`);
}
console.log(`Repeated names: ${clusters.length}; byte-identical duplicates: ${duplicates.length}.`);

if(duplicates.length){
 console.error('Byte-identical tracked scripts were found. Keep one source of truth:');
 for(const duplicate of duplicates){
  console.error(`  ${duplicate.name}:`);
  for(const file of duplicate.files)console.error(`    ${file}`);
 }
 if(check)process.exit(1);
}
