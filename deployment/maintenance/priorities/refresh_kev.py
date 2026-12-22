# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Fetch the complete public CISA catalog without sending inventory or credentials."""
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

URL = 'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json'
LIMIT = 16 * 1024**2
CACHE = Path('/var/lib/utilibre-kev/catalog.json')


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError('Unexpected KEV redirect')


def parse_catalog(raw, now):
    if len(raw) > LIMIT:
        raise ValueError('Oversized catalog')
    data = json.loads(raw)
    ids = sorted(row['cveID'] for row in data['vulnerabilities'])
    if (len(ids) != data['count'] or not 1000 <= len(ids) <= 50000 or
            len(set(ids)) != len(ids) or any(not re.fullmatch(r'CVE-[0-9]{4}-[0-9]{4,}', v) for v in ids)):
        raise ValueError('Incomplete or malformed KEV catalog')
    released = datetime.fromisoformat(data['dateReleased'])
    if released > now + timedelta(minutes=5) or released < now - timedelta(days=14):
        raise ValueError('Unexpected KEV release date')
    return {'released': released.isoformat(), 'retrieved': now.isoformat(), 'ids': ids}


def refresh(dest=CACHE):
    req = Request(URL, headers={'User-Agent': 'Utilibre-KEV/1.0'})
    with build_opener(ProxyHandler({}), NoRedirect()).open(req, timeout=25) as response:
        if response.status != 200 or response.url != URL:
            raise ValueError('Unexpected KEV response')
        raw = response.read(LIMIT + 1)
    result = parse_catalog(raw, datetime.now(timezone.utc))
    if dest.exists():
        previous = json.loads(dest.read_bytes())
        if datetime.fromisoformat(previous['released']) > datetime.fromisoformat(result['released']):
            raise ValueError('KEV release moved backwards')
    temp = dest.with_suffix('.next')
    temp.write_text(json.dumps(result) + '\n')
    temp.replace(dest)
    print(f"Downloaded {len(result['ids'])} KEV IDs. Released {result['released']}")


if __name__ == '__main__':
    os.umask(0o077)
    refresh()
