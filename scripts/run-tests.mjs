#!/usr/bin/env node
// Run the repository test suite. Host-bound tests read live state under
// /var/lib/utilibre-maintenance or /opt/utilibre and are excluded by default so
// CI stays hermetic; `npm run test:host` runs everything on the host.
import {readdir, readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const hostMode=process.argv.includes('--host');
const listOnly=process.argv.includes('--list');
const manifest=JSON.parse(await readFile(new URL('./host-tests.json',import.meta.url),'utf8'));
const skipDirectories=new Set(['node_modules','.git','dist','server-built','__pycache__','.agents','.impeccable']);

async function walk(directory,found=[]){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  if(skipDirectories.has(entry.name))continue;
  const full=path.join(directory,entry.name);
  if(entry.isDirectory())await walk(full,found);
  else if(entry.name.endsWith('.test.mjs'))found.push(path.relative(root,full));
 }
 return found;
}

const all=(await walk(root)).sort();
const known=new Set(all);
const hostPaths=manifest.tests.map(test=>test.path);
const missing=hostPaths.filter(file=>!known.has(file));
if(missing.length){
 console.error('host-tests.json references files that no longer exist:');
 for(const file of missing)console.error(`  ${file}`);
 console.error('Update scripts/host-tests.json so host coverage cannot silently disappear.');
 process.exit(1);
}

const hostSet=new Set(hostPaths);
const hostBound=all.filter(file=>hostSet.has(file));
const hermetic=all.filter(file=>!hostSet.has(file));
const selected=hostMode?all:hermetic;

console.log(`Discovered ${all.length} test files: ${hermetic.length} hermetic, ${hostBound.length} host-bound.`);
if(!hostMode&&hostBound.length){
 console.log('Host-bound tests are skipped here; run `npm run test:host` on the host:');
 for(const test of manifest.tests)console.log(`  ${test.path} - ${test.reason}`);
}
if(listOnly){for(const file of selected)console.log(file);process.exit(0);}
if(!selected.length){console.error('No test files selected.');process.exit(1);}

const concurrency=Math.max(1,Math.min(4,availableParallelism()-1));
const child=spawn(process.execPath,['--test',`--test-concurrency=${concurrency}`,...selected],{cwd:root,stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',(code,signal)=>process.exit(signal?1:code??1));
