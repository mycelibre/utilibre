"""Signed Alpine libfontenc update with complete image-file comparison."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.request

os.umask(0o077)
HERE = Path(__file__).resolve().parent
OLD = HERE.parent / 'security-20261122'
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
queue = json.loads((ROOT / 'before-security-queue.json').read_text())
rows = [r for r in queue['items'] if r['id'] == 'CVE-2026-109908' and r['status'] == 'needs-review' and r['package'] == 'libfontenc']
assert len(rows) == 1 and rows[0]['containers'] == ['utilibre-reader-evaluation-fourget-1']
row = rows[0]
url = 'https://dl-cdn.alpinelinux.org/alpine/v3.23/main/x86_64/libfontenc-1.1.10-r0.apk'
packages = ROOT / 'packages'
packages.mkdir(exist_ok=True)
package = packages / 'libfontenc-1.1.10-r0.apk'
if not package.exists():
    with urllib.request.urlopen(url, timeout=30) as response:
        data = response.read(1024*1024)
    assert len(data) < 1024*1024
    package.write_bytes(data)
package.chmod(0o644)
# The retained build verifies the APK signature with the image's trusted keys
# before installing it with network disabled. Download hash alone is not trust.
inputs = {'minimumFreeBytes': 8*1024**3, 'exporterSha256': sha(OLD.parent / 'security-20261109/zlib-check.py'),
          'packages': {'libfontenc': {'name': 'libfontenc', 'version': '1.1.10-r0',
             'file': package.name, 'sha256': sha(package), 'url': url}}, 'fixtures': {},
          'rows': [{'key': 'fourget', 'base': row['artifact'], 'containers': row['containers'],
             'release': '3.23.6', 'packages': {'libfontenc': '1.1.8-r0'},
             'approval': 'preparation-only', 'candidate': 'utilibre-fourget:fontenc-20261126'}]}
manifest = HERE / 'fontenc-inputs.json'
manifest.write_text(json.dumps(inputs, indent=2)+'\n')
original = OLD / 'prepare-nginx.py'
code = original.read_text()
for old,new in [
    ('HERE = Path(__file__).resolve().parent', 'HERE = Path(' + repr(str(OLD)) + ')'),
    ("ROOT = Path('/var/lib/utilibre-maintenance/security-20261122')", 'ROOT = Path(' + repr(str(ROOT)) + ')'),
    ("INPUTS = json.loads((HERE/'nginx-inputs.json').read_text())", 'INPUTS = json.loads(Path(' + repr(str(manifest)) + ').read_text())')]:
    assert code.count(old) == 1
    code = code.replace(old,new)
code = code.replace("ROOT/'nginx'", "ROOT/'fontenc'")
old = """        version=native(im,'nginx','-v').decode().strip()  # nginx prints version on stderr; checked below too.
        info=native(im,'sh','-ec','nginx -v 2>&1; nginx -V 2>&1').decode()
        assert 'nginx/1.30.' in info"""
new = """        info=native(im,'sh','-ec',"mkfontscale -v 2>&1; php -r 'echo PHP_VERSION;'").decode()
        assert '1.2.' in info and '8.4.' in info
        checks.append({'imageId':im,'nativeFontConsumerAndPhp':True})"""
assert code.count(old)==1
code=code.replace(old,new)
adapter=ROOT/'prepare-fontenc-adapter.py'
adapter.write_text(code)
sys.argv=[str(adapter),'fourget']
exec(compile(code,str(adapter),'exec'),{'__file__':str(adapter),'__name__':'__main__'})
