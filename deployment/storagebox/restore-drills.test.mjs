// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, mkdir, writeFile, rm, readdir, cp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {sources,inspectSnapshot} from './backup-native.mjs';
import {verifySelection,finishDrill} from './restore-selection.mjs';
import {policy,sha} from './completion.mjs';

const python=(script,...args)=>execFileSync('python3',['-IBO','-c',script,...args],{stdio:'pipe',timeout:15000});
const seed=`
import sqlite3,sys
with sqlite3.connect(sys.argv[1]) as db:
    for name in sys.argv[2:]:
        db.execute('create table "' + name + '" (id int primary key)')
    db.execute('create table controls (id integer primary key, permitted int)')
    db.executemany('insert into controls values (?,1)', [(1,),(2,),(3,)])
`;
const reconcile=`
import sys,sqlite3,tarfile,pathlib
root=pathlib.Path(sys.argv[1])
target=root/'isolated'
target.mkdir()
with tarfile.open(root/'files-and-private.tar.gz') as f:
    f.extractall(target,filter='data')
with sqlite3.connect(root/sys.argv[2]) as db:
    if db.execute('pragma integrity_check').fetchone()!=('ok',): sys.exit(2)
    if not sys.argv[4]: sys.exit(3)
    db.execute('delete from controls where id=2')
    db.execute('update controls set permitted=0 where id=3')
    (target/sys.argv[3]/'deleted').unlink()
with sqlite3.connect(root/sys.argv[2]) as db:
    if db.execute('select * from controls order by id').fetchall()!=[(1,1),(3,0)]: sys.exit(4)
    if (target/sys.argv[3]/'surviving').read_bytes()!=b'fiction' or (target/sys.argv[3]/'deleted').exists(): sys.exit(5)
`;
for(const [id,database,folder,config,tables] of [
  ['kitchenowl','database.db','data/upload','app.env','user household recipe item'],
  ['newsletters','kill-the-newsletter.db','data/files','smtp.key','feeds feedEntries feedEntryEnclosures'],
  ['wishlist','prod.db','uploads','admin.json','user group list items session system_config']
]) test('clean-target SQLite + attachments under -O, '+id,async t=>{
  const work=await mkdtemp(join(tmpdir(),'drill-'));
  t.after(()=>rm(work,{recursive:true,force:true}));
  const src=await readFile(new URL('../'+id+'/backup.py',import.meta.url),'utf8');
  for(const valid of [false,true]){
    const root=join(work,String(valid)),base=join(root,id),backups=join(base,'backups');
    for(const dir of ['backups','data','private',folder])await mkdir(join(base,dir),{recursive:true});
    await mkdir(join(root,'reports'));
    if(valid)await writeFile(join(base,'private',config),'fiction');
    for(const name of ['surviving','deleted'])await writeFile(join(base,folder,name),'fiction');
    python(seed,join(base,'data',database),...tables.split(' '));
    const code=src.replaceAll('/opt/utilibre',root).replace('shutil.disk_usage(base).free','(10*1024**3)');
    assert.ok(!code.includes('/opt/'));
    if(valid)python(code);else assert.throws(()=>python(code));
    const [generation]=await readdir(backups);
    const spec={...sources.find(x=>x.id===id),root:backups};
    if(!valid){
      assert.ok((await readdir(join(backups,generation))).includes('SHA256.json'));
      await assert.rejects(inspectSnapshot(spec));continue;
    }
    const selected=await inspectSnapshot(spec);
    for(const target of ['pending','approved'])await cp(selected.directory,join(work,target,generation),{recursive:true,preserveTimestamps:true});
    await rm(root,{recursive:true});
    const exercise=async token=>{
      const copy=await inspectSnapshot({...spec,root:join(work,token?'approved':'pending')});
      python(reconcile,copy.directory,database,folder.split('/').at(-1),token);
    };
    await assert.rejects(exercise(''),error=>error.status===3);
    await exercise('synthetic-journal');
  }
});

test('new target needs only a trusted receipt, encrypted selection and recovered bytes',async t=>{
  const root=await mkdtemp(join(tmpdir(),'drill-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const spec={id:'fixture',root:'/opt/utilibre/fictional',pattern:/^a$/,marker:'SHA256.json'};
  const directory=spec.root+'/a',files=[directory+'/'+spec.marker,directory+'/control'];
  const manifest=JSON.stringify({control:sha('x')}),size=manifest.length+1;
  const keyFiles=['private.pem','certificate.pem'].map(f=>'/opt/utilibre/pack-backup-key/'+f);
  const plan={bytes:size,policy,snapshots:[{id:spec.id,directory,files,manifest:sha(manifest),bytes:size}],keyFiles,hashes:{}};
  for(const file of [...files,...keyFiles]){
    await mkdir(join(root,file,'..'),{recursive:true});
    const content=file===files[0]?manifest:'x';
    await writeFile(root+file,content);
    plan.hashes[file]=sha(content);
  }
  const bytes=JSON.stringify(plan),status={policy,bytes:size,selectionHash:sha(bytes)};
  await verifySelection(root,status,bytes,[spec]);
  await assert.rejects(verifySelection(root,status,bytes,[{...spec,id:'substituted'}]));
  await assert.rejects(verifySelection(root,status,bytes+' ',[spec]));
  await writeFile(root+files[1],'unrelated');
  await assert.rejects(verifySelection(root,status,bytes,[spec]));
});

test('cleanup failure cannot publish success and recovery points use native generation times',async()=>{
  const plan={snapshots:[{completedAt:'2026-01-08T19:00:00Z'},{completedAt:'2026-01-08T13:00:00Z'}]};
  const start=Date.parse('2026-01-09T01:00:00Z');
  await assert.rejects(finishDrill(plan,start,async()=>{throw Error('cleanup');}),/cleanup/);
  const result=await finishDrill(plan,start,async()=>{},()=>start+10);
  assert.equal(result.temporaryDownloadedCopiesRemoved,true);
  assert.equal(result.elapsedMs,10);
  assert.equal(result.oldestComponent,'2026-01-08T13:00:00.000Z');
  assert.equal(result.newestPoint,'2026-01-08T19:00:00.000Z');
  await assert.rejects(finishDrill(plan,start,async()=>{},()=>start-1),/clock/);
});
