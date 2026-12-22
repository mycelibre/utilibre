# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Wait inside the app namespace. Only contact the native listener once."""

from http.client import HTTPConnection
from pathlib import Path
from time import monotonic, sleep


def listening(table):
    for line in table.splitlines()[1:]:
        fields = line.split()
        if (len(fields) >= 4 and fields[3] == '0A'
                and fields[1] in {'00000000:1F40', '0100007F:1F40'}):
            return True
    return False


def ready():
    deadline = monotonic() + 15
    while not listening(Path('/proc/net/tcp').read_text(encoding='ascii')):
        if monotonic() >= deadline:
            return False
        sleep(0.25)
    conn = HTTPConnection('127.0.0.1', 8000, timeout=4)
    try:
        conn.request('GET', '/')
        with conn.getresponse() as response:
            return response.status == 200
    finally:
        conn.close()


if __name__ == '__main__':
    raise SystemExit(0 if ready() else 1)
