#!/usr/bin/env node
// Run the repository test suite. Environment-bound tests need live host state,
// root, host tools, or portal dependencies and are excluded by default so CI
// stays hermetic; `npm run test:host` runs everything on the host. Portal tests
// are covered by the Portal checks workflow.
import {readdir, readFile} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const hostMode=process.argv.includes('--host');
const listOnly=process.argv.includes('--list');
const manifest=JSON.parse(await readFile(new URL('./environment-tests.json',import.meta.url),'utf8'));
const skipDirectories=new Set(['node_modules','.git','dist','server-built','__pycache__','.agents','.impeccable','portal']);

const additional=[];
async function walk(directory,found=[]){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  if(skipDirectories.has(entry.name))continue;
  const full=path.join(directory,entry.name);
  if(entry.isDirectory())await walk(full,found);
  else if(entry.name.endsWith('.test.mjs'))found.push(path.relative(root,full));
  else if(/^(test[_-].+|.+\.test)\.(py|sh|mjs)$/.test(entry.name))additional.push(path.relative(root,full));
 }
 return found;
}

const all=(await walk(root)).sort();
const delegated=JSON.parse(await readFile(new URL('./additional-tests.json',import.meta.url),'utf8'));
if(JSON.stringify(additional.sort())!==JSON.stringify(Object.values(delegated).flat().sort()))throw Error('Classify missing, new or duplicate test entry points in additional-tests.json');
for(const [kind,files] of Object.entries(delegated)){
 if(!['offline','live','host-review','container','ci-separate'].includes(kind))throw Error('Unknown test disposition');
 if(listOnly)for(const file of files)console.log(kind,file);
}
for(const file of delegated.offline)if(file.endsWith('.mjs'))all.push(file);
const known=new Set(all);
const environmentPaths=manifest.tests.map(test=>test.path);
const missing=environmentPaths.filter(file=>!known.has(file));
if(missing.length){
 console.error('environment-tests.json references files that no longer exist:');
 for(const file of missing)console.error(`  ${file}`);
 console.error('Update scripts/environment-tests.json so coverage cannot silently disappear.');
 process.exit(1);
}

const environmentSet=new Set(environmentPaths);
const environmentBound=all.filter(file=>environmentSet.has(file));
const hermetic=all.filter(file=>!environmentSet.has(file));
const selected=hostMode?all:hermetic;

console.log(`Discovered ${all.length} test files: ${hermetic.length} hermetic, ${environmentBound.length} environment-bound.`);
console.log('Portal tests are excluded here; the Portal checks workflow runs them with portal dependencies.');
if(!hostMode&&environmentBound.length){
 console.log('Environment-bound tests are skipped here; run `npm run test:host` on the host:');
 for(const test of manifest.tests)console.log(`  ${test.path} - ${test.reason}`);
}
if(listOnly){for(const file of selected)console.log(file);process.exit(0);}
if(!selected.length){console.error('No test files selected.');process.exit(1);}

for(const file of delegated.offline.filter(file=>file.endsWith('.py'))){
 const result=spawnSync('python3',['-IB',file],{cwd:root,stdio:'inherit',timeout:120000});
 if(result.status!==0)process.exit(1);
}
const concurrency=Math.max(1,Math.min(4,availableParallelism()-1));
const child=spawn(process.execPath,['--test',`--test-concurrency=${concurrency}`,...selected],{cwd:root,stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',(code,signal)=>process.exit(signal?1:code??1));
