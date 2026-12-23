#!/usr/bin/env python3
"""SQLite backup and bounded isolated recovery verification; secrets remain private."""
import datetime,hashlib,json,os,pathlib,shutil,sqlite3,tarfile,tempfile
os.umask(0o077);base=pathlib.Path('/opt/utilibre/newsletters')
if shutil.disk_usage(base).free < 5*1024**3:raise SystemExit('Less than 5 GiB free; backup refused')
out=base/'backups'/datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H-%M-%SZ');out.mkdir(mode=0o700)
with sqlite3.connect(f'file:{base}/data/kill-the-newsletter.db?mode=ro',uri=True) as src,sqlite3.connect(out/'kill-the-newsletter.db') as dst:src.backup(dst)
with tarfile.open(out/'files-and-private.tar.gz','w:gz') as a:
 a.add(base/'data/files',arcname='files');a.add(base/'private',arcname='private')
(out/'SHA256.json').write_text(json.dumps({p.name:hashlib.sha256(p.read_bytes()).hexdigest()for p in out.iterdir()},indent=2)+'\n')
manifest = (out / 'SHA256.json').read_bytes()
with tempfile.TemporaryDirectory(prefix='newsletters-restore-',dir='/opt/utilibre/reports') as restored:
 r=pathlib.Path(restored);shutil.copy2(out/'kill-the-newsletter.db',r/'kill-the-newsletter.db')
 with sqlite3.connect(r/'kill-the-newsletter.db') as db:
  if db.execute('PRAGMA integrity_check').fetchone()!=('ok',): raise ValueError('integrity')
  if db.execute('PRAGMA foreign_key_check').fetchall(): raise ValueError('foreign keys')
  counts={t:db.execute('SELECT COUNT(*) FROM "'+t+'"').fetchone()[0]for t in ['feeds','feedEntries','feedEntryEnclosures']}
 with tarfile.open(out/'files-and-private.tar.gz') as a:a.extractall(r,filter='data')
 if not (r/'private/smtp.key').is_file(): raise ValueError('missing configuration')
 (out/'RESTORE-VERIFIED.json').write_text(json.dumps({'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'isolated SQLite integrity/foreign keys and upload/config archive extraction; no production writes','counts':counts},indent=2)+'\n')
if manifest != (out / 'SHA256.json').read_bytes():
    raise ValueError('changed manifest')
for filename, expected in json.loads(manifest).items():
    if hashlib.sha256((out / filename).read_bytes()).hexdigest() != expected:
        raise ValueError('changed payload')
receipt = {
    'source': 'newsletters', 'generation': out.name,
    'manifest': hashlib.sha256(manifest).hexdigest(),
    'verifier': 1, 'scope': 'sqlite-archive', 'result': 'passed',
    'checkedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(
        timespec='milliseconds').replace('+00:00', 'Z'),
}
with (out / '.verifying').open('x') as pending:
    json.dump(receipt, pending)
    pending.flush()
    os.fsync(pending.fileno())
(out / '.verifying').replace(out / 'verification.json')
print(out)
