// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, utimes, rm, readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {inspectSnapshot, sources} from './backup-native.mjs';
import {planLocal, pruneLocal, classes, day} from './local-retention.mjs';
import {sha} from './completion.mjs';

const wall='wallabag.sqlite.cms';
const ordinary=['forms.dump.cms','forms-files.tar.gz.cms','cryptpad.tar.gz.cms','private-config.tar.gz.cms'];
const now=Date.now()-day;
test('only two independently verified current Wallabag packs can replace a standalone generation', async t=>{
  const root=await mkdtemp(join(tmpdir(),'pack-policy-'));
  const pack=sources.find(s=>s.id==='pack'), original=pack.root;
  t.after(async()=>{pack.root=original;await rm(root,{recursive:true,force:true})});
  const standalone={...classes.find(s=>s.id==='wallabag'),root:join(root,'archives')};
  await mkdir(standalone.root);
  const ssl=(args,input)=>execFileSync('openssl',args,{cwd:root,input,stdio:['pipe','pipe','pipe']});
  ssl(['req','-x509','-newkey','rsa:2048','-nodes','-keyout','key','-out','cert','-subj','/CN=test','-days','1']);
  const payload=ssl(['cms','-encrypt','-aes-256-gcm','-binary','-outform','DER','cert'],'fictional');
  async function create(spec,age,withDb,damage=''){
    const date=new Date(now-day*age),dir=join(spec.root,date.toISOString().replace(/[:.]/g,'-'));
    await mkdir(dir);
    const files=[...(spec.id==='pack'?ordinary:[]),...(withDb?[wall]:[])];
    const raw=damage==='empty'?Buffer.alloc(0):damage==='invalid'?Buffer.from('bad'):
      spec.id!=='pack'||damage==='replay'?payload:
      ssl(['cms','-encrypt','-aes-256-gcm','-binary','-outform','DER','cert'],'fictional');
    const manifest=files.map(f=>sha(f===wall?raw:payload)+'  '+f+'\n').join('');
    for(const f of [...files,'SHA256SUMS','COMPLETE']){
      const value=f==='SHA256SUMS'?manifest:f==='COMPLETE'?(spec.id==='pack'?
        'Local encrypted snapshot; restore verification is separate.\n':'Encrypted local SQLite snapshot; restore verification separate.\n'):
        f===wall?(damage==='changed'?Buffer.from('other'):raw):payload;
      if(f===wall&&damage==='missing')continue;
      await writeFile(join(dir,f),value,{mode:0o600});await utimes(join(dir,f),date,date);
    }
    await utimes(dir,date,date);
    return dir;
  }
  const old=await create(standalone,20,true);
  for(const [a,b,age,damage] of [[false,true],[true,false],[false,false],[true,true,16],
    ...['empty','invalid','changed','missing'].map(x=>[true,true,1,x])]){
    pack.root=await mkdtemp(join(root,'packs-'));
    await create(pack,age||1,a,damage);await create(pack,1/24,b);
    if(b)await inspectSnapshot(pack,now);
    else await assert.rejects(inspectSnapshot(pack,now));
    await assert.rejects(planLocal(standalone,now));
  }
  pack.root=await mkdtemp(join(root,'packs-'));
  await create(pack,1,true,'replay');
  await create(pack,1/24,true,'replay');
  await assert.rejects(planLocal(standalone,now),/independent-wallabag/);
  pack.root=await mkdtemp(join(root,'packs-'));
  const previous=await create(pack,1,true);
  await create(pack,1/24,true);
  const valid=await planLocal(standalone,now);
  assert.equal(valid.remove.length,1);
  await writeFile(join(previous,wall),'damaged');
  await assert.rejects(pruneLocal(standalone,valid,now));
  assert.deepEqual(await readFile(join(old,wall)),payload);
});

test('only an explicit retirement removes Wallabag from required pack membership',async()=>{
  const {members}=await import('../pack/membership.mjs');
  assert.deepEqual(members(),[...ordinary,wall]);
  assert.deepEqual(members('decommissioned'),ordinary);
  assert.throws(()=>members('absent'));
});
