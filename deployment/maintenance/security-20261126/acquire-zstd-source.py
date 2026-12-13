"""Authenticate Debian's exact fixed Zstandard source for a Bookworm rebuild."""
import datetime
import hashlib
import json
import lzma
import os
from pathlib import Path
import subprocess
import urllib.request

os.umask(0o077)
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
out = ROOT / 'zstd-source'
out.mkdir(exist_ok=True)
sha = lambda b: hashlib.sha256(b).hexdigest()
release = ROOT / 'debian-acquisition/trixie-security/InRelease'
verified = out / 'verified-release'
if not verified.exists():
    subprocess.run(['sqv', '--keyring', '/usr/share/keyrings/debian-archive-keyring.pgp',
                    '--cleartext', '--output', str(verified), str(release)],
                   check=True, capture_output=True, timeout=30)

def fetch(url, path, limit):
    if path.exists():
        return path.read_bytes()
    with urllib.request.urlopen(url, timeout=30) as response:
        assert response.url.startswith('https://deb.debian.org/')
        data = response.read(limit+1)
        assert len(data) <= limit
    path.write_bytes(data)
    return data

entry = next(line.strip().split() for line in verified.read_text().split('\nSHA256:\n')[1].splitlines()
             if line.strip().endswith(' main/source/Sources.xz'))
index = fetch('https://deb.debian.org/debian-security/dists/trixie-security/main/source/Sources.xz',
              out/'Sources.xz', 32*1024**2)
assert len(index) == int(entry[1]) and sha(index) == entry[0]
matches = []
for stanza in lzma.decompress(index).decode().split('\n\n'):
    fields = dict(line.split(': ', 1) for line in stanza.splitlines() if ': ' in line and not line.startswith(' '))
    if fields.get('Package') == 'libzstd' and fields.get('Version') == '1.5.7+dfsg-1+deb13u1':
        matches.append((stanza, fields))
assert len(matches) == 1
stanza, fields = matches[0]
(out/'source-index.txt').write_text(stanza+'\n')
files = []
for line in stanza.split('Checksums-Sha256:\n')[1].splitlines():
    if not line.startswith(' '): break
    digest, size, name = line.split()
    assert '/' not in name and fields['Directory'] == 'pool/updates/main/libz/libzstd'
    url = 'https://deb.debian.org/debian-security/'+fields['Directory']+'/'+name
    data = fetch(url, out/name, 64*1024**2)
    assert len(data) == int(size) and sha(data) == digest
    files.append({'file': name, 'sha256': digest, 'size': int(size), 'url': url})
(out/'acquired.json').write_text(json.dumps({'date': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'sourceVersion': fields['Version'], 'releaseSha256': sha(release.read_bytes()),
    'indexSha256': sha(index), 'files': files, 'deployed': False}, indent=2)+'\n')
print('Exact fixed Debian source authenticated; not installed')
