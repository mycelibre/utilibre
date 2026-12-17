# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Render the dedicated edge site to stdout. Never edit or reload the active file."""
import base64
import ipaddress
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent


def render(address, vkey):
    ip = ipaddress.IPv4Address(address)
    if not any(ip in ipaddress.ip_network(cidr) for cidr in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')):
        raise ValueError('Expected a private origin address')
    key = re.fullmatch(r'utilibre\.org/witness\+[0-9a-f]{8}\+([A-Za-z0-9+/]{44})', vkey)
    if not key or base64.b64decode(key[1], validate=True)[0] != 4:
        raise ValueError('Expected the verified public cosignature/v1 vkey')
    block = (ROOT / 'Caddyfile.snippet').read_text(encoding='utf8')
    text = (ROOT / 'about.txt').read_text(encoding='utf8').rstrip()
    if (block.count('witness.utilibre.org {') != 1 or block.count('    handle {') != 1
            or block.count('{$WITNESS_PRIVATE_IPV4}') != 1 or text.count('@PUBLIC_VKEY@') != 1
            or 'ABOUT' in text or '{' in text or '}' in text):
        raise ValueError('Review the changed edge templates')
    site = block[block.index('witness.utilibre.org {'):].replace('{$WITNESS_PRIVATE_IPV4}', str(ip))
    about = '''    @info {
        method GET HEAD
        path /about
    }
    handle @info {
        header Content-Type "text/plain; charset=utf-8"
        header Cache-Control "no-store"
        header X-Content-Type-Options nosniff
        respond <<ABOUT
''' + text.replace('@PUBLIC_VKEY@', vkey) + '''
ABOUT
    }
'''
    return site.replace('    handle {', about + '    handle {')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Supply the private IPv4 address and pipe the verified public vkey to stdin.')
    sys.stdout.write(render(sys.argv[1], sys.stdin.read(256).removesuffix('\n')))
