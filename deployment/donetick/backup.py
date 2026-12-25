#!/usr/bin/env python3
"""Consistent native-state snapshot; preserve every backup until operator policy changes."""
import datetime,hashlib,json,os,pathlib,shutil,sqlite3,subprocess,tarfile,tempfile
os.umask(0o077)
base=pathlib.Path('/opt/utilibre/donetick')
if shutil.disk_usage(base).free < 5*1024**3:raise SystemExit('Less than 5 GiB free; backup refused')
out=base/'backups'/datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H-%M-%SZ');out.mkdir(mode=0o700)
# The app is withdrawn. Do not start it to back up its retained volume.
# Reject a rollback or another running container with the same data mount.
def require_offline():
 ids=subprocess.check_output(['docker','ps','--quiet','--filter','volume='+str(base/'data')],text=True)
 if ids.strip():raise RuntimeError('Donetick volume in use. Stop here and review rollback status.')
require_offline()
with sqlite3.connect((base/'data/donetick.db').as_uri()+'?mode=ro',uri=True) as src,sqlite3.connect(out/'donetick.db') as dst:
 src.backup(dst)
with tarfile.open(out/'files-and-private.tar.gz','w:gz') as a:
 a.add(base/'data/storage',arcname='storage');a.add(base/'private/app.env',arcname='private/app.env')
require_offline()
with tempfile.TemporaryDirectory(prefix='donetick-restore-',dir='/opt/utilibre/reports') as td:
 r=pathlib.Path(td)
 for dbfile in out.glob('donetick.db*'):shutil.copy2(dbfile,r/dbfile.name)
 with sqlite3.connect(r/'donetick.db') as db:
  if db.execute('PRAGMA integrity_check').fetchone()!=('ok',): raise ValueError('integrity')
  if db.execute('PRAGMA foreign_key_check').fetchall(): raise ValueError('foreign keys')
  counts={t:db.execute('SELECT COUNT(*) FROM "'+t+'"').fetchone()[0]for t in ['users','circles','chores']}
 with tarfile.open(out/'files-and-private.tar.gz') as a:a.extractall(r,filter='data')
 if not (r/'private/app.env').is_file(): raise ValueError('missing configuration')
 (out/'RESTORE-VERIFIED.json').write_text(json.dumps({'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'isolated SQLite integrity/foreign keys and file/config extraction; native restored launch verified separately','counts':counts},indent=2)+'\n')
(out/'SHA256.json').write_text(json.dumps({p.name:hashlib.sha256(p.read_bytes()).hexdigest()for p in out.iterdir()},indent=2)+'\n')
print(out)
