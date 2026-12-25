// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import {execFileSync} from 'node:child_process';
test('the only community unit dispatches every required producer under both locks',()=>{
  execFileSync('python3',['-IB','-c',`
import tempfile, runpy, fcntl
from pathlib import Path
from types import SimpleNamespace
d=runpy.run_path('deployment/community/new-services-backup.py')
base=Path('deployment')
unit=base/'community/utilibre-community-backup.service'
assert list(base.rglob(unit.name))==[unit]
assert 'flock -s -w 90 -o /opt/utilibre/data/backups /usr/bin/python3 /home/ubuntu/freetools/deployment/community/new-services-backup.py' in unit.read_text()
services=['original-community','opengist','linkding','vikunja','bytestash','gathio','razzia']
assert list(d['REQUIRED'])==services
with tempfile.TemporaryDirectory() as t:
 root=Path(t)
 lock=root/'lock'
 seen=[]
 def run(args,**kw):
  seen.append(Path(args[1]).relative_to(root).as_posix())
  return SimpleNamespace(returncode=int(seen[-1]==fault))
 for name,path in d['REQUIRED'].items():
  assert (base/path).is_file()
  (root/path).parent.mkdir(exist_ok=True)
  (root/path).touch()
 fault=''
 d['dispatch'](root,lock,run)
 assert seen==['community/scheduled-backup.mjs',*['community/'+n+'-backup.py' for n in services[1:5]],'calendar/gathio-backup.py','razzia/backup.py']
 for name,path in d['REQUIRED'].items():
  for missing in [True,False]:
   seen.clear()
   if missing:(root/path).unlink()
   fault='' if missing else path
   try:d['dispatch'](root,lock,run)
   except SystemExit as exc:assert name in str(exc)
   else:raise AssertionError(name)
   assert len(seen)==7-int(missing)
   (root/path).touch()
 with lock.open('a') as f:
  seen.clear()
  fcntl.flock(f,fcntl.LOCK_EX)
  try:d['dispatch'](root,lock,run)
  except BlockingIOError:pass
  else:raise AssertionError('second writer')
  assert not seen
`],{cwd:new URL('../../../',import.meta.url),stdio:'pipe'});
});

test('Vikunja transfers a validated zip across unit mounts and retains a failed dump',()=>{
  execFileSync('python3',['-IB','-c',`
import tempfile, runpy, zipfile, stat
from pathlib import Path
move=runpy.run_path('deployment/community/vikunja-backup.py')['transfer_dump']
unit=Path('deployment/community/utilibre-community-backup.service').read_text()
assert '/opt/utilibre/community-data/vikunja ' in unit
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/'source'
 q=Path(d)/'backup'
 with zipfile.ZipFile(p,'w') as z: z.writestr('records','fictional')
 move(p,q)
 assert not p.exists() and stat.S_IMODE(q.stat().st_mode)==0o600
 with zipfile.ZipFile(q) as z: assert z.read('records')==b'fictional'
 p.write_bytes(b'bad')
 for dest in [q,Path(d)/'bad']:
  try: move(p,dest)
  except (FileExistsError,zipfile.BadZipFile): pass
  else: raise RuntimeError('unexpected replacement')
  assert p.read_bytes()==b'bad'
`]);
});
