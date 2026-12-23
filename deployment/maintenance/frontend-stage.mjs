// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function frontendStage(root, commit, file, expected, subdir='.') {
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'});
  if(!/^[a-f0-9]{40}$/.test(commit)||git('rev-parse','HEAD').trim()!==commit||
     git('rev-parse','--show-toplevel').trim()!==realpathSync(root)) throw Error('Unexpected upstream identity');
  if(!['.','frontend'].includes(subdir))throw Error('Unknown frontend layout');
  const dir=resolve(root,subdir);
  if(realpathSync(dir)!==dir)throw Error('Redirected frontend tree');
  const lock=readFileSync(file);
  if(digest(lock)!==expected)throw Error('Unexpected frontend lock');
  const original=path=>git('show',commit+':'+path);
  function stage(manifest) {
    const record=JSON.parse(lock).packages[''];
    for(const key of ['dependencies','devDependencies']){
      const entries=x=>JSON.stringify(Object.entries(x[key]??{}).sort());
      if(entries(manifest)!==entries(record))throw Error('Manifest disagrees with lock');
    }
    const hashes={};
    for(const [name,bytes] of [['package.json',JSON.stringify(manifest,null,2)+'\n'],['package-lock.json',lock]]){
      const path=resolve(dir,name);
      const old=lstatSync(path,{throwIfNoEntry:false});
      if(old&&(!old.isFile()||old.nlink!==1))throw Error('Unsafe package destination');
      writeFileSync(path,bytes);
      hashes[name]=digest(readFileSync(path));
      if(hashes[name]!==digest(bytes))throw Error('Incomplete stage');
    }
    return {commit,hashes};
  }
  return {original,stage};
}
