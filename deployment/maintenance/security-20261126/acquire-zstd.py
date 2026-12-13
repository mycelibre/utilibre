"""Download exact Zstandard security packages using signed Debian indexes."""
import hashlib
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
original = HERE.parent / 'security-20261109/acquire-debian.py'
code = original.read_text()
old = "root=Path('/var/lib/utilibre-maintenance/security-20261109')"
assert code.count(old) == 1
code = code.replace(old, 'root=Path(' + repr(str(ROOT)) + ')')
start = code.index("want={'trixie':")
end = code.index('\nif ubuntu:', start)
code = code[:start] + "want={'trixie':{'libzstd1':'1.5.7+dfsg-1+deb13u1','libzstd-dev':'1.5.7+dfsg-1+deb13u1','zstd':'1.5.7+dfsg-1+deb13u1'}}" + code[end:]
adapter = ROOT / 'acquire-zstd.py'
adapter.write_text(code)
(ROOT / 'acquire-zstd.sha256').write_text(hashlib.sha256(original.read_bytes()).hexdigest()+' '+str(original)+'\n')
sys.argv = [str(adapter), '--download']
exec(compile(code, str(adapter), 'exec'), {'__file__': str(adapter), '__name__': '__main__'})
