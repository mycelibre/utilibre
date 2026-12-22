# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Assemble a disposable operator preview from seven locally installed static images."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
LOCK = json.loads((HERE / 'images.json').read_text())
TOOLS = ('bentopdf', 'excalidraw', 'drawio', 'image-scrubber', 'omnitools', 'qr-offline', 'cyberchef')


def digest(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError(f'Expected regular file {path.name}')
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def assemble(root, sources):
    if set(LOCK) != set(TOOLS):
        raise ValueError('Unexpected tool set')
    services = {}
    for port, tool in enumerate(TOOLS, 18701):
        record = LOCK[tool]
        image, = json.loads(subprocess.check_output(
            ['docker', 'image', 'inspect', record['tag']], timeout=45))
        if (image['Id'] != record['image'] or image['Architecture'] != 'amd64'
                or image['Config']['Entrypoint'] != ['nginx', '-g', 'daemon off;']
                or image['Config'].get('Volumes')):
            raise ValueError(f'Unexpected image for {tool}')
        source = sources / f'{tool}-utilibre.tar.gz'
        if digest(source) != record['source']:
            raise ValueError(f'Source bundle changed for {tool}')
        # One origin per app. Deliberately omit the public gateway and shared /apps/ mount.
        services[tool] = {
            'image': record['tag'], 'pull_policy': 'never', 'restart': 'no',
            'user': '101:101', 'read_only': True, 'cap_drop': ['ALL'],
            'security_opt': ['no-new-privileges:true'], 'logging': {'driver': 'none'},
            'mem_limit': '128m', 'cpus': 0.5, 'pids_limit': 32,
            'tmpfs': ['/tmp:rw,noexec,nosuid,nodev,size=8m,mode=1777'],
            'ports': [f'127.0.0.1:{port}:{port}'], 'networks': [tool],
            'volumes': [f'./{tool}.conf:/etc/nginx/nginx.conf:ro',
                        f'./{tool}:/srv/utilibre-source:ro'],
            'healthcheck': {'test': ['CMD', 'wget', '-q', '-O', '/dev/null', f'http://127.0.0.1:{port}/'],
                            'interval': '1m', 'timeout': '5s', 'retries': 3},
        }

    root.mkdir(mode=0o700, exist_ok=False)
    try:
        template = (HERE / 'nginx.conf').read_text()
        for port, tool in enumerate(TOOLS, 18701):
            # The pinned production build uses absolute first-party WASM endpoints.
            # The replacement is fixed at assembly time, never derived from Host.
            assets = ''
            if tool == 'bentopdf':
                assets = ('sub_filter_once off; sub_filter_types application/javascript text/javascript; '
                          f'sub_filter "https://pdf.utilibre.org/wasm/" "http://127.0.0.1:{port}/wasm/";')
            conf = root / f'{tool}.conf'
            fallback = '/index.html' if tool == 'omnitools' else '=404'
            conf.write_text(template.replace('@PORT@', str(port)).replace('@LOCAL_ASSETS@', assets)
                            .replace('@FALLBACK@', fallback))
            conf.chmod(0o644)
            folder = root / tool
            folder.mkdir()
            folder.chmod(0o755)
            filename = f'{tool}-utilibre.tar.gz'
            archive = shutil.copyfile(sources / filename, folder / filename)
            if digest(archive) != LOCK[tool]['source']:
                raise ValueError('Source changed during copy')
            archive.chmod(0o644)
            index = folder / 'index.html'
            index.write_text(f'<!doctype html><meta charset="utf-8"><title>{tool}</title>'
                             f'<a download href="{filename}">Source / Código fuente · {tool}</a>\n')
            index.chmod(0o644)
        spec = {'name': 'utilibre-intranet-preview', 'services': services,
                'networks': {tool: {'internal': True} for tool in TOOLS}}
        compose = root / 'compose.json'
        compose.write_text(json.dumps(spec, indent=2) + '\n')
        subprocess.run(['docker', 'compose', '-f', compose, 'config', '--quiet'], check=True, timeout=30)
    except BaseException:
        shutil.rmtree(root)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path, help='new directory on disk')
    parser.add_argument('--sources', type=Path, default=Path('/opt/utilibre/toolbox-public'))
    args = parser.parse_args()
    assemble(args.out.resolve(), args.sources.resolve())
