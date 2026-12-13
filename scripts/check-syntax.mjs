#!/usr/bin/env node
// Parse every tracked JavaScript module. Catches broken imports, truncated
// files and merge damage without running anything.
import {execFile, execFileSync} from 'node:child_process';
import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const execFileAsync=promisify(execFile);
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const extensions=/\.(?:mjs|cjs|js)$/;
const skipDirectories=new Set(['node_modules','.git','dist','server-built','__pycache__']);

function tracked(){
 try{
  return execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024}).split('\0').filter(Boolean);
 }catch{
  return null;
 }
}

async function walk(directory,found=[]){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  if(skipDirectories.has(entry.name))continue;
  const full=path.join(directory,entry.name);
  if(entry.isDirectory())await walk(full,found);
  else if(extensions.test(entry.name))found.push(path.relative(root,full));
 }
 return found;
}

const files=(tracked()??await walk(root)).filter(file=>extensions.test(file)).sort();
const failures=[];
let next=0;

async function worker(){
 while(next<files.length){
  const file=files[next++];
  try{
   await execFileAsync(process.execPath,['--check',file],{cwd:root});
  }catch(error){
   failures.push({file,message:(error.stderr||error.message||'').trim().split('\n').slice(0,4).join('\n')});
  }
 }
}

await Promise.all(Array.from({length:Math.min(8,files.length)},worker));
if(failures.length){
 console.error(`Syntax check failed for ${failures.length}/${files.length} files:`);
 for(const failure of failures)console.error(`\n${failure.file}\n${failure.message}`);
 process.exit(1);
}
console.log(`Syntax check passed for ${files.length} JavaScript files.`);
