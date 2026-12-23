// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {execFileSync} from 'node:child_process';
import test from 'node:test';
test('paired cutover restores both components on each fault and preserves originals on success',()=>{
  execFileSync('python3',['-IB','-c',`
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from runpy import run_path
cutover=run_path('deployment/utilibre/scripts/recover.py')['cutover']
for fault in range(6):
 with TemporaryDirectory() as d:
  data=Path(d)
  stage=data/'stage'
  for root,marker in ((data,'old'),(stage,'new')):
   r=root/'freshrss'
   (r/'extensions').mkdir(parents=True)
   (r/'data/users/user').mkdir(parents=True)
   for f in ['data/config.php','data/users/user/config.php']:
    (r/f).write_text('<?php '+marker)
  state={'freshrss':'old','candidate':'new'}
  calls=[]
  def step():
   calls.append(1)
   if len(calls)==fault: raise OSError('fixture')
  def rename(a,b):
   step()
   assert b not in state
   state[b]=state.pop(a)
  original=Path.rename
  def move(a,b):
   step()
   return original(a,b)
  with patch.object(Path,'rename',move):
   try:
    cutover(data,stage,'candidate','test',rename,lambda db:step())
    assert fault==0
   except OSError:
    assert fault>0
  expected='old' if fault else 'new'
  assert state['freshrss']==expected
  assert (data/'freshrss/data/config.php').read_text()=='<?php '+expected
  if not fault: assert state['freshrss_pre_test']=='old'
  else: assert state['candidate']=='new'
`],{env:{PATH:process.env.PATH,TMPDIR:process.env.TMPDIR},cwd:new URL('../../../',import.meta.url)});
});
