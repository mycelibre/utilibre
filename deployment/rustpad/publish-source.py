#!/usr/bin/env python3
"""Publish clean pinned upstream source and the exact small deployment recipe."""
from pathlib import Path
import argparse, hashlib, json, shutil, subprocess, tarfile, tempfile
parser = argparse.ArgumentParser()
parser.add_argument('--output-directory', type=Path, default=Path('/opt/utilibre/toolbox-public'))
parser.add_argument('--work-directory', type=Path, default=Path('/opt/utilibre'))
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
source = Path('/opt/utilibre/community-src/rustpad')
revision = '54e4a9383c84d7317af42a7ddb177ce8bcba058d'
assert subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip() == revision
stage = Path(tempfile.mkdtemp(prefix='rustpad-source-',dir=args.work_directory))
upstream = stage / 'upstream.tar'
subprocess.run(['git','-C',str(source),'archive','--format=tar','--output',str(upstream),revision],check=True)
check = stage / 'check'; check.mkdir()
with tarfile.open(upstream) as t: t.extractall(check,filter='data')
subprocess.run(['python3',str(root/'deployment/rustpad/apply-patches.py'),str(check)],check=True)
# Check that every patched tracked file is reproduced; lockfiles and focused
# tests have dedicated recipe files, and no generated/runtime data is copied.
with (check/'rustpad-server/src/rustpad.rs').open('a') as f: f.write((root/'deployment/rustpad/bounds-unit.rs').read_text())
shutil.copy2(root/'deployment/rustpad/bounds-integration.rs',check/'rustpad-server/tests/utilibre_bounds.rs')
for lock in ['Cargo.lock','package-lock.json']: shutil.copy2(root/'deployment/rustpad'/lock,check/lock)
# The serving checkout can still be on the previous release. These three
# measured transitions cover the dependency recipe and the existing footer patch.
transitions = {
    'Cargo.lock': ('622dcb18143651f09f2f50628a416f056fbccba69365b8a6c026a30029299498', '03e55186f39a56adbe1c0ec0de8ec4305c406e0e6dd2864baaed2083b7d4f391'),
    'rustpad-server/Cargo.toml': ('d518393c4bed704315384f6814472f993e14d0ed07797b70c0b1caad75e8508b', '99e2155a0a7fe84dd904d10c07eb9b7986777d5283948f4e0b6e532fac4aeafe'),
    'src/Footer.tsx': ('83dc9e11b843809b069d44388e0c1640e93e76d37f9f8b3baed21282711e88e3', '48405ae549fe7ceb8c3926248c3af2bdde8b0abe2132510a08c063d1b9530c56'),
}
for path in subprocess.check_output(['git','-C',str(source),'ls-files','-z'],text=True).split('\0'):
    if not path:
        continue
    actual = (source/path).read_bytes()
    rebuilt = (check/path).read_bytes()
    if actual != rebuilt:
        pair = hashlib.sha256(actual).hexdigest(), hashlib.sha256(rebuilt).hexdigest()
        assert transitions.get(path) == pair, f'Recipe mismatch: {path}'
archive=stage/'rustpad-sqlx091-20261212.tar.gz'
with tarfile.open(archive,'w:gz') as out, tarfile.open(upstream) as src:
    for item in src.getmembers():
        assert item.isfile() or item.isdir(), 'Unexpected source link/device'
        stream=src.extractfile(item) if item.isfile() else None
        item.name='upstream/'+item.name;out.addfile(item,stream)
    files=list((root/'deployment/rustpad').glob('*'))+[root/'docs/records/rustpad-deployment-2026-10-09.md']
    # Include the binary-only auditable overlay recipe and its inventory checks,
    # as well as the existing full source rebuild. Never package build reports.
    audit_files=subprocess.check_output(['git','-C',str(root),'ls-files','deployment/maintenance/rust-auditable'],text=True).splitlines()
    files += [root/path for path in audit_files]
    for path in sorted(files):
        assert path.is_file() and not path.is_symlink()
        assert path.suffix not in {'.env','.key','.pem'}
        out.add(path,arcname=str(path.relative_to(root)),recursive=False)
public=args.output_directory / archive.name
if public.exists(): shutil.copy2(public,stage/'previous-rustpad-sqlx091-20261212.tar.gz')
shutil.copy2(archive,public.with_suffix('.tmp'));public.with_suffix('.tmp').replace(public);public.chmod(0o644)
hash=hashlib.sha256(public.read_bytes()).hexdigest()
print(json.dumps({'sha256':hash,'url':'https://tools.utilibre.org/utilibre-source/rustpad-sqlx091-20261212.tar.gz?revision='+hash[:12],'revision':revision,'version':'54e4a93-sqlx091-source-20261212'}))
