"""Compile the portable ordinary-API fixture with the retained Bookworm compiler."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

os.umask(0o077)
HERE = Path(__file__).resolve().parent
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
out = ROOT/'fixtures'
out.mkdir(exist_ok=True)
out.chmod(0o755)
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
pins=json.loads((ROOT/'debian-acquisition/authenticated.json').read_text())['packages']
payload=out/'zstd-payload'; payload.mkdir(exist_ok=True); payload.chmod(0o755)
for name in ('libzstd1','libzstd-dev'):
    pin=pins['trixie/'+name]; deb=ROOT/'debian-acquisition'/pin['file']; assert sha(deb)==pin['sha256']
    subprocess.run(['dpkg-deb','-x',str(deb),str(payload)],check=True)
for p in payload.rglob('*'):
    if p.is_dir(): p.chmod(p.stat().st_mode|0o555)
shutil.copyfile(HERE/'zstd-native.c',out/'zstd-native.c'); (out/'zstd-native.c').chmod(0o644)
binary=out/'zstd-native'
assert not binary.exists()
subprocess.run(['docker','run','--rm','--network','none','--read-only','--cap-drop','ALL',
    '--security-opt','no-new-privileges','--memory','192m','--cpus','.5','--pids-limit','32',
    '--tmpfs','/tmp:rw,size=32m,mode=1777','-v',str(out)+':/fixture',
    '--entrypoint','gcc','utilibre-kerberos-compiler-bookworm:20261110',
    '-O2','-Wall','-Wextra','-Werror','-I/fixture/zstd-payload/usr/include',
    '-L/fixture/zstd-payload/usr/lib/x86_64-linux-gnu',
    '/fixture/zstd-native.c','-lzstd','-o','/fixture/zstd-native'],check=True,timeout=45)
binary.chmod(0o755)
(out/'zstd-native.json').write_text(json.dumps({'sourceSha256':sha(HERE/'zstd-native.c'),
    'binarySha256':sha(binary),'compiler':'utilibre-kerberos-compiler-bookworm:20261110',
    'testPurpose':'Ordinary API/ABI compatibility; not exploit reproduction'},indent=2)+'\n')
print('Portable Zstandard compatibility fixture compiled')
