"""Rebuild the fixed source with Bookworm tooling; no runtime deployment."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

os.umask(0o077)
HERE = Path(__file__).resolve().parent
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
source = ROOT/'zstd-source'
out = ROOT/'zstd-bookworm-build'
assert not out.exists()
out.mkdir()
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
pins = json.loads((source/'acquired.json').read_text())
for p in pins['files']:
    assert sha(source/p['file']) == p['sha256']
source.chmod(0o755)
for p in source.iterdir():
    if p.is_file(): p.chmod(0o644)
base = subprocess.check_output(['docker','image','inspect','--format','{{.Id}}',
    'utilibre-kerberos-compiler-bookworm:20261110'], text=True).strip()
context = out/'compiler-context'
context.mkdir()
(context/'Dockerfile').write_text('FROM '+base+'\nUSER 0\nRUN apt-get update && apt-get install -y --no-install-recommends cmake help2man less lz4 liblz4-dev liblzma-dev zlib1g-dev && rm -rf /var/lib/apt/lists/*\n')
with (out/'compiler-build.log').open('w') as log:
    subprocess.run(['docker','build','--pull=false','--cpu-period','100000','--cpu-quota','100000',
                    '--memory','1g','-t','utilibre-zstd-builder:bookworm-20261126',str(context)],
                   check=True, stdout=log, stderr=subprocess.STDOUT, timeout=600,
                   env={**os.environ,'DOCKER_BUILDKIT':'0'})
compiler = subprocess.check_output(['docker','image','inspect','--format','{{.Id}}',
    'utilibre-zstd-builder:bookworm-20261126'], text=True).strip()
results = out/'results'
results.mkdir()
os.chown(results,65534,65534)
scratch = out/'scratch'
scratch.mkdir()
os.chown(scratch,65534,65534)
assert shutil.disk_usage(scratch).free > 16*1024**3
recipe = out/'recipe'
recipe.mkdir()
recipe.chmod(0o755)
shutil.copyfile(HERE/'zstd-bookworm-inner.py', recipe/'inner.py')
(recipe/'inner.py').chmod(0o644)
with (out/'runner.log').open('w') as log:
    subprocess.run(['docker','run','--rm','--network','none','--read-only','--cap-drop','ALL',
        '--security-opt','no-new-privileges','--user','65534:65534','--cpus','2','--memory','14g',
        '--memory-swap','14g','--pids-limit','2048','--log-driver','none','--ulimit','core=0',
        '-v',str(scratch)+':/work',
        '--tmpfs','/tmp:rw,exec,nosuid,nodev,size=128m,mode=1777',
        '-v',str(source)+':/source:ro','-v',str(recipe)+':/recipe:ro',
        '-v',str(results)+':/output','--entrypoint','python3',compiler,'/recipe/inner.py'],
        stdout=log, stderr=subprocess.STDOUT, check=True, timeout=3600)
(out/'compiler.json').write_text(json.dumps({'base':base,'compiler':compiler,
    'sourceReceiptSha256':sha(source/'acquired.json'),'recipeSha256':sha(recipe/'inner.py'),
    'network':'none during source build and tests','deployed':False},indent=2)+'\n')
print('Bookworm Zstandard source build and native tests passed; not deployed')
