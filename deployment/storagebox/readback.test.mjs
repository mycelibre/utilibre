// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm, chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {verifySelection} from './restore-selection.mjs';
import {sha,policy} from './completion.mjs';

test('retrieval rejects a permission swap or an extra file even with the correct selection digest',async t=>{
  const target=await mkdtemp(join(tmpdir(),'edition-'));
  t.after(()=>rm(target,{recursive:true,force:true}));
  const root='/opt/utilibre/fictional', directory=root+'/one';
  const files=[directory+'/SHA256.json',directory+'/data'];
  const manifest=JSON.stringify({data:sha('x')}),size=manifest.length+1;
  const keys=['private.pem','certificate.pem'].map(f=>'/opt/utilibre/pack-backup-key/'+f);
  const plan={bytes:size,policy,snapshots:[{id:'sample',directory,files,bytes:size,manifest:sha(manifest)}],keyFiles:keys,hashes:{},metadata:{}};
  for(const file of [...keys,...files]){
    await mkdir(dirname(target+file),{recursive:true});
    const value=file===files[0]?manifest:'x';
    await writeFile(target+file,value,{mode:0o600});
    plan.metadata[file]={mode:0o600,bytes:value.length};
    plan.hashes[file]=sha(value);
  }
  const bytes=JSON.stringify(plan);
  const check=()=>verifySelection(target,{policy,bytes:size,selectionHash:sha(bytes)},bytes,
    [{id:'sample',root,pattern:/^one$/,marker:'SHA256.json'}]);
  await check();
  await chmod(target+files[1],0o640);
  await assert.rejects(check(),/mismatch/);
  await chmod(target+files[1],0o600);
  await writeFile(target+directory+'/other','x');
  await assert.rejects(check(),/mismatch/);
});

test('trusted selection still has to agree with the producer manifest and payload sizes',async t=>{
  const target=await mkdtemp(join(tmpdir(),'source-edition-'));
  t.after(()=>rm(target,{recursive:true,force:true}));
  const root='/opt/utilibre/fictional', directory=root+'/one';
  const spec={id:'calendar',root,pattern:/^one$/,marker:'SHA256SUMS'};
  const keyFiles=['private.pem','certificate.pem'].map(f=>'/opt/utilibre/pack-backup-key/'+f);
  async function verify({names=['state.tar.gz','private-config.tar.gz'],empty=false,swap=false,wrongBytes=false,marker=spec.marker}={}){
    const files=[marker,...names].map(f=>directory+'/'+f);
    const data=empty?'':'x';
    const manifest=names.map(n=>sha(swap?'y':data)+'  '+n+'\n').join('');
    const bytes=manifest.length+names.length*data.length+Number(wrongBytes);
    const plan={policy,bytes,hashes:{},keyFiles,metadata:{},
      snapshots:[{id:spec.id,directory,files,manifest:sha(manifest),bytes}]};
    for(const file of [...files,...keyFiles]){
      const content=file===files[0]?manifest:keyFiles.includes(file)?'key':data;
      await mkdir(dirname(target+file),{recursive:true});
      await writeFile(target+file,content,{mode:0o600});
      plan.hashes[file]=sha(content);
      plan.metadata[file]={bytes:content.length,mode:0o600};
    }
    const selection=JSON.stringify(plan);
    return verifySelection(target,{policy,bytes,selectionHash:sha(selection)},selection,[{...spec,marker}]);
  }
  await assert.rejects(verify({marker:'unsupported'}),/mismatch/);
  await rm(target+directory+'/unsupported');
  assert.equal((await verify()).metadataMatched,true);
  await assert.rejects(verify({swap:true}));
  await assert.rejects(verify({empty:true}));
  await assert.rejects(verify({wrongBytes:true}));
  await rm(target+directory+'/private-config.tar.gz');
  await assert.rejects(verify({names:['state.tar.gz','other.tar.gz']}));
});
