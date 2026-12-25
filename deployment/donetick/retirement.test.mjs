// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const script=readFileSync(new URL('./backup.py',import.meta.url),'utf8');

test('offline Donetick recovery points need a quiescent volume and a readable database',()=>{
  // Run the real producer over fictional state. Never give it a Docker endpoint.
  const result=execFileSync('python3',['-IB','-c',`
import os,sys,pathlib,tempfile,sqlite3,subprocess,json,hashlib
from unittest.mock import patch
src=sys.stdin.read()
for case in ['retained','mounted','raced','offline','missing','corrupt']:
 with tempfile.TemporaryDirectory() as work:
  root=pathlib.Path(work)
  base=root/'donetick'
  for p in (root/'reports',base/'backups',base/'private',base/'data/storage'):
   p.mkdir(parents=True)
  (base/'private/app.env').write_text('FICTIONAL=true')
  (base/'data/storage/control').write_text('synthetic')
  file=base/'data/donetick.db'
  if case=='corrupt':file.write_bytes(b'not a database')
  elif case!='missing':
   with sqlite3.connect(file) as db:
    for table in ['users','circles','chores']:db.execute('create table '+table+'(n int)')
    db.execute('insert into circles values (7)')
  calls=[]
  def docker(argv,**kwargs):
   if argv!=['docker','ps','--quiet','--filter','volume='+str(base/'data')]:raise AssertionError('unexpected docker operation')
   calls.append(1)
   if case=='offline':raise subprocess.CalledProcessError(1,argv)
   return 'container' if case=='mounted' or case=='raced' and len(calls)>1 else ''
  code=src.replace('/opt/utilibre',work)
  if work not in code or '/opt/utilibre' in code:raise AssertionError('fixture root')
  with patch('subprocess.check_output',docker),patch('subprocess.run',side_effect=AssertionError('unexpected subprocess')),patch('shutil.disk_usage') as usage:
   usage.return_value.free=10*1024**3
   try:exec(compile(code,'backup.py','exec'),{})
   except (RuntimeError,sqlite3.DatabaseError,subprocess.CalledProcessError):
    if case=='retained':raise
   else:
    if case!='retained':raise AssertionError(case)
  manifests=list(base.glob('backups/*/SHA256.json'))
  if len(manifests)!=int(case=='retained'):raise AssertionError('unexpected publication')
  if manifests:
   path=manifests[0]
   hashes=json.loads(path.read_text())
   for key in ['RESTORE-VERIFIED.json','donetick.db','files-and-private.tar.gz']:
    if hashlib.sha256((path.parent/key).read_bytes()).hexdigest()!=hashes[key]:raise AssertionError('wrong hashes')
   with sqlite3.connect(path.parent/'donetick.db') as db:
    if db.execute('select n from circles').fetchall()!=[(7,)]:raise AssertionError('lost control')
print('verified')
`],{input:script,encoding:'utf8',env:{PATH:process.env.PATH,TMPDIR:process.env.TMPDIR||'/var/tmp'}});
  assert.equal(result.trim().split('\n').at(-1),'verified');
});
