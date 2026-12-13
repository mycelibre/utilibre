"""Isolated Debian build with packaging-only compatibility adjustments."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

assert Path('/.dockerenv').exists() and os.getuid() == 65534
out = Path('/output')
source = Path('/source')
work = Path('/work/src')
version = '1.5.7+dfsg-1+deb13u1~utilibre12u1'
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
pins = json.loads((source/'acquired.json').read_text())
for p in pins['files']: assert sha(source/p['file']) == p['sha256']
os.environ.update({'LC_ALL':'C.UTF-8','DEB_BUILD_OPTIONS':'parallel=1',
                   'DEBFULLNAME':'Utilibre maintainers','DEBEMAIL':'admin@utilibre.org'})
with (out/'extract.log').open('w') as log:
    subprocess.run(['dpkg-source','--no-check','-x',str(next(source.glob('*.dsc'))),str(work)],
                   check=True, stdout=log, stderr=subprocess.STDOUT, timeout=60)
os.chdir(work)
before = {str(p.relative_to(work)):sha(p) for p in work.rglob('*') if p.is_file() and not p.is_symlink()}
control = work/'debian/control'
text = control.read_text()
for old,new in [(' debhelper (>> 13.15.2~),',' debhelper-compat (= 13),'),
                (' dh-package-notes,\n',''),(' dpkg-build-api (= 1),\n',''),('X-DH-Compat: 14\n','')]:
    assert text.count(old) == 1
    text = text.replace(old,new)
control.write_text(text)
rules = work/'debian/rules'
text = rules.read_text()
old = 'include /usr/share/debhelper/dh_package_notes/package-notes.mk\n'
assert text.count(old) == 1
rules.write_text(text.replace(old,''))
# Debian's conventional backport suffix sorts below the source suite version.
# This is a new candidate package, never an installed-package downgrade.
subprocess.run(['dch','--force-bad-version','--newversion',version,'Rebuild the complete Debian security correction with Bookworm tooling; only adapt debhelper compatibility and optional package notes.'],check=True)
changed = {p:{'before':digest,'after':sha(work/p)} for p,digest in before.items() if sha(work/p)!=digest}
assert set(changed) == {'debian/control','debian/rules','debian/changelog'}
(out/'source-scope.json').write_text(json.dumps({'passed':True,'runtimeSourceUnchanged':True,
    'changed':changed,'sourceVersion':pins['sourceVersion'],'candidateVersion':version},indent=2)+'\n')
subprocess.run(['dpkg-checkbuilddeps'],check=True)
with (out/'source-package.log').open('w') as log:
    subprocess.run(['dpkg-source','-b','.'],check=True,stdout=log,stderr=subprocess.STDOUT,timeout=60)
for p in Path('/work').iterdir():
    if p.is_file() and p.name.endswith(('.dsc','.tar.xz','.tar.gz')): shutil.copyfile(p,out/p.name)
with (out/'build-packages.lock').open('w') as log:
    subprocess.run(['dpkg-query','-W','-f=${binary:Package}=${Version}\n'],check=True,stdout=log)
with (out/'build.log').open('w') as log:
    subprocess.run(['dpkg-buildpackage','-b','-us','-uc'],check=True,stdout=log,stderr=subprocess.STDOUT,timeout=3300)
for p in Path('/work').iterdir():
    if p.is_file() and p.name.endswith(('.deb','.buildinfo','.changes')) and '-dbgsym_' not in p.name:
        shutil.copyfile(p,out/p.name)
(out/'built.json').write_text(json.dumps({'passed':True,'date':datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'candidateVersion':version,'network':'none','deployed':False,
    'artifacts':{p.name:sha(p) for p in out.iterdir() if p.is_file()}},indent=2)+'\n')
