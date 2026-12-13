"""Build the upstream QUIC correction on the retained, authenticated source.

Preserves all eight earlier patches and native Debian tests. Candidates only.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys

os.umask(0o077)
HERE = Path(__file__).resolve().parent
OLD = HERE.parent / 'security-20261122'
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
assert sys.argv[1:] in (['normal'], ['fips'], ['dhi'])
variant = sys.argv[1]
work = ROOT / ('openssl-' + variant)
work.mkdir(mode=0o700, exist_ok=True)
source = work / 'openssl-source'
source.mkdir(mode=0o755, exist_ok=True)
recipe = work / 'recipe'
recipe.mkdir(mode=0o755, exist_ok=True)
recipe.chmod(0o755)
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
inputs = json.loads((OLD / ('openssl-fips-inputs.json' if variant == 'fips' else 'openssl-inputs.json')).read_text())
inputs['candidateVersion'] = '3.5.9-1~deb13u1+utilibre2' + ('akfips1' if variant == 'fips' else '')
if variant == 'dhi':
    dhi = ROOT.parent / 'security-20261122/dhi-successors/source'
    acquired = json.loads((dhi / 'acquired.json').read_text())
    selected = next(s for s in acquired['sources'] if s['source'] == 'openssl')
    assert selected['version'] == '3.5.9-1~deb13u1+dhi0'
    retained = json.loads((dhi / 'retained-fixes.json').read_text())
    assert retained['passed'] and len(retained['patches']) == 8
    assert retained['sourceAcquisitionSha256'] == sha(dhi / 'acquired.json')
    assert retained['sourceArchiveSha256'] == sha(dhi / 'openssl_3.5.9-1~deb13u1+dhi0.debian.tar.xz')
    inputs['sourceVersion'] = selected['version']
    inputs['candidateVersion'] = selected['version'] + '+utilibre1'
    inputs['sourceFiles'] = selected['files']
    # The authenticated DHI acquisition deliberately reuses Debian's common
    # upstream archive. Include that exact archive in the isolated mount.
    if not any(p['file'] == 'openssl_3.5.9.orig.tar.gz' for p in inputs['sourceFiles']):
        upstream = next(p for p in json.loads((OLD/'openssl-inputs.json').read_text())['sourceFiles']
                        if p['file'] == 'openssl_3.5.9.orig.tar.gz')
        assert upstream['sha256'] in (dhi/('openssl_'+selected['version']+'.dsc')).read_text()
        inputs['sourceFiles'].append(upstream)
    inputs['patches'] = []  # The authenticated DHI source already contains all eight.
    inputs['retainedVendorFixesSha256'] = sha(dhi / 'retained-fixes.json')
patch = {'advisory': 'CVE-2026-107494',
         'commit': '734c6cd7444bdbf589bfec917e47598c1b21ddd3',
         'sha256': 'c1726a50d589b2dc289727865c184382c2bd846733ddb139427062713ebeb5bd',
         'file': 'CVE-2026-107494.patch',
         'url': 'https://github.com/openssl/openssl/commit/734c6cd7444bdbf589bfec917e47598c1b21ddd3.patch'}
inputs['patches'].append(patch)
for p in inputs['sourceFiles'] + inputs['patches']:
    origin = (ROOT / 'openssl-source' / p['file'] if p == patch else
              OLD / p['file'] if p['file'] == 'openssl-ak-fips.patch' else
              dhi / p['file'] if variant == 'dhi' and (dhi/p['file']).exists() else
              ROOT.parent / 'security-20261122/openssl-source' / p['file'])
    assert sha(origin) == p['sha256']
    target = source / p['file']
    if not target.exists(): shutil.copyfile(origin, target)
    assert sha(target) == p['sha256']
    target.chmod(0o644)
manifest = json.dumps(inputs, indent=2)+'\n'
(recipe / 'openssl-inputs.json').write_text(manifest)
(recipe / 'openssl-inputs.json').chmod(0o644)
(HERE / ('openssl-' + variant + '-inputs.json')).write_text(manifest)
inner = (OLD / 'openssl-inner.py').read_text()
inner = inner.replace("'a/providers/', 'a/test/'", "'a/providers/', 'a/test/', 'a/VERSION.dat'")
inner = inner.replace('All eight upstream patches apply exactly', 'All pinned upstream patches apply exactly')
inner = inner.replace('Apply eight pinned upstream OpenSSL security corrections;',
                      'Retain earlier corrections and apply upstream QUIC retransmission fix CVE-2026-107494;')
(recipe / 'openssl-inner.py').write_text(inner)
(recipe / 'openssl-inner.py').chmod(0o644)
coordinator = (OLD / 'prepare-openssl.py').read_text()
for old, new in [
    ('HERE = Path(__file__).resolve().parent', 'HERE = Path(' + repr(str(recipe)) + ')'),
    ("ROOT = Path('/var/lib/utilibre-maintenance/security-20261122')", 'ROOT = Path(' + repr(str(work)) + ')')]:
    assert coordinator.count(old) == 1
    coordinator = coordinator.replace(old, new)
(work / 'coordinator.py').write_text(coordinator)
(work / 'recipe-proof.json').write_text(json.dumps({
    'retainedCoordinatorSha256': sha(OLD / 'prepare-openssl.py'),
    'retainedInnerSha256': sha(OLD / 'openssl-inner.py'),
    'innerSha256': sha(recipe / 'openssl-inner.py'), 'variant': variant,
    'manifestSha256': sha(recipe / 'openssl-inputs.json'), 'newPatch': patch,
    'productionChanged': False}, indent=2)+'\n')
sys.argv = [str(work / 'coordinator.py'), 'build']
exec(compile(coordinator, str(work / 'coordinator.py'), 'exec'), {'__file__': str(work / 'coordinator.py'), '__name__': '__main__'})
