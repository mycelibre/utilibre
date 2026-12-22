# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Build a self-contained, reviewable notice installer on stdout. Uses Python 3 and Node 24."""
from pathlib import Path
import subprocess
import sys


def package():
    here = Path(__file__).parent
    template = (here / 'install.py').read_text(encoding='utf-8')
    marker = 'SCRIPT = None  # replaced by the packager'
    if template.count(marker) != 1:
        raise ValueError('Missing unique script insertion point')
    js = subprocess.check_output(['node', str(here / 'build.mjs')]).decode('utf-8')
    subprocess.run(['node', '--check', '-'], input=js.encode('utf-8'), check=True)
    return template.replace(marker, 'SCRIPT = ' + repr(js))


if __name__ == '__main__':
    sys.stdout.buffer.write(package().encode('utf-8'))
