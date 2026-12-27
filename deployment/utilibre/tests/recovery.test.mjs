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
   (r/'data/config.php').write_text("<?php return array('db'=>array('type'=>'pgsql','base'=>'freshrss','user'=>'freshrss','prefix'=>'freshrss_'),'default_user'=>'user');")
   (r/'data/users/user/config.php').write_text("<?php return array('enabled'=>true,'language'=>'en');")
   (r/'marker').write_text(marker)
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
    cutover(data,stage,'candidate','test',rename,lambda db,users:step())
    assert fault==0
   except OSError:
    assert fault>0
  expected='old' if fault else 'new'
  assert state['freshrss']==expected
  assert (data/'freshrss/marker').read_text()==expected
  if not fault: assert state['freshrss_pre_test']=='old'
  else: assert state['candidate']=='new'
`],{env:{PATH:process.env.PATH,TMPDIR:process.env.TMPDIR},cwd:new URL('../../../',import.meta.url)});
});

test('archived PHP must be nonempty literal data and live pairing requires separate confirmation',()=>{
  execFileSync('python3',['-IBO','-c',`
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from runpy import run_path
m=run_path('deployment/utilibre/scripts/recover.py')
def reject(fn,*args):
 try: fn(*args)
 except ValueError: return
 raise RuntimeError('invalid input accepted')
with TemporaryDirectory() as d:
 p=Path(d)/'config.php'
 for bad in ['plain text','<?php','<?php return array();','<?php return 1;',
             "<?php return array('a'=>false,'a'=>true);",
             "<?php return array('a'=>true); exit();",
             "<?php return array('a'=>getenv('TEST'));"]:
  p.write_text(bad)
  reject(m['literal_config'],p)
 p.write_text("<?php return array('a'=>array(0=>true,1=>NULL,2=>3.14));")
 m['ensure'](m['literal_config'](p)=={'a':{0:True,1:None,2:3.14}})
 with patch('sys.stdin.isatty',return_value=True), patch('builtins.input',return_value='b'*64):
  reject(m['authorize_pair'],'a'*64)
  m['authorize_pair']('b'*64)
 with patch('sys.stdin.isatty',return_value=False):
  reject(m['authorize_pair'],'b'*64)
`]);
});

test('a failed staging cleanup still attempts database cleanup and never stops FreshRSS',()=>{
  execFileSync('python3',['-IB','-c',`
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from runpy import run_path
m=run_path('deployment/utilibre/scripts/recover.py')
recover=m['recover']
with TemporaryDirectory() as d:
 root=Path(d)
 (root/'SHA256SUMS').write_text('fixture')
 (root/'postgres').mkdir()
 (root/'postgres/freshrss.dump').touch()
 calls=[]
 fake=lambda *args,**kwargs:None
 with patch.dict(recover.__globals__,checked_files=fake,stage_files=fake,verify_db=fake,
                 pg=lambda op,*args,**kwargs:calls.append(op),
                 compose=lambda *args:calls.append('compose')), \
      patch('tempfile.mkdtemp',return_value=d),patch('shutil.rmtree',side_effect=OSError('cleanup')):
  try: recover(root,True,False)
  except OSError as e: m['ensure'](str(e)=='cleanup')
  else: raise RuntimeError('cleanup failure hidden')
  m['ensure'](calls==['createdb','pg_restore','dropdb'])
`]);
});

test('FreshRSS checks the same username boundaries before reading files and querying PostgreSQL',()=>{
  execFileSync('python3',['-IB','-c',String.raw`
from runpy import run_path
from unittest.mock import Mock
app = run_path('deployment/utilibre/scripts/recover.py')
valid = app['valid_username']
check = app['verify_db']
sql = Mock(side_effect=RuntimeError('unexpected database query'))
check.__globals__['sql'] = sql
for name in ['a', '9', '_a', 'reader-test@dept.example', 'a' * 39]:
    assert valid(name)
for name in ['', '_', '-name', '@name', '.name', 'a' * 40, 'a/b', 'a\\b',
             'a b', 'a"b', "a'b", 'a|b', 'a\n', 'aé', None]:
    assert not valid(name)
    try:
        check('fixture', ['reader', name])
    except ValueError:
        continue
    raise AssertionError('invalid account accepted')
sql.assert_not_called()
`]);
});
