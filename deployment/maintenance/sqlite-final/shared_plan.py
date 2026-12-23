# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Group reusable SQLite build inputs without merging application release gates."""
from argparse import ArgumentParser
from hashlib import file_digest
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
DIGEST = re.compile('sha256:[a-f0-9]{64}')


def plan(pins, runtime, archives=None):
    if pins['schemaVersion'] != 1 or pins['authorizesRelease'] is not False or not pins['images']:
        raise ValueError('Expected a staging-only inventory')
    groups = {}
    consumers = {}
    seen = set()
    for role, spec in sorted(pins['images'].items()):
        parent = spec['parentImage']
        candidate = spec['candidateImage']
        if (not DIGEST.fullmatch(parent) or not DIGEST.fullmatch(candidate)
                or candidate == parent or candidate in seen):
            raise ValueError('Missing, duplicate or unpinned candidate')
        seen.add(candidate)
        dependency = runtime['images'].get(role)
        live = parent
        # A later release changes the rollout state, never the build lineage.
        # The two overlap roles were explicitly reviewed at staging time.
        if role in {'records-grist', 'community-uptime-kuma'} or dependency:
            if (not dependency or dependency.get('status') not in ('staged', 'released')
                    or dependency.get('imageId') != parent
                    or dependency.get('semverLayer', {}).get('candidateConfig') != spec['parentConfig']
                    or not DIGEST.fullmatch(dependency.get('base', ''))
                    or dependency['base'] in (parent, candidate)):
                raise ValueError('Runtime prerequisite missing or changed')
            live = dependency['base']
        if len(set(spec['profiles']) - {'cli'}) != 1 or len(spec['profiles']) != len(set(spec['profiles'])):
            raise ValueError('One library profile required per image')
        requested = {}
        for profile in spec['profiles']:
            info = pins['profiles'][profile]
            package = 'sqlite3' if profile == 'cli' else 'libsqlite3-0'
            archive = info['archive']
            digest = info['sha256']
            if (not re.fullmatch(r'[0-9A-Za-z.+~-]+', info['version']) or
                    archive != f"{package}_{info['version']}_amd64.deb" or
                    not re.fullmatch('[a-f0-9]{64}', digest)):
                raise ValueError('Unpinned package or invalid path')
            if archive not in groups:
                if archives is not None:
                    source = archives / archive
                    if source.is_symlink() or not source.is_file():
                        raise ValueError('Expected regular archive')
                    with source.open('rb') as f:
                        if file_digest(f, 'sha256').hexdigest() != digest:
                            raise ValueError('Archive differs from reviewed input')
                groups[archive] = dict(sha256=digest, consumers=[])
            batch = groups[archive]
            if digest != batch['sha256']:
                raise ValueError('Conflicting pins for one archive')
            batch['consumers'].append(role)
            requested[package] = (info['originalVersion'], info['version'])
        if len(set(requested.values())) != 1:
            raise ValueError('CLI and library version transitions must agree')
        consumers[role] = dict(parent=parent, original=live, candidate=candidate,
                               prerequisite=parent if live != parent else None, packages=requested)
    return dict(authorizesRelease=False, archivesChecked=archives is not None,
                packages=groups, images=consumers)


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('--archives', type=Path)
    args = parser.parse_args()
    inventory = json.loads((HERE / 'inputs.json').read_bytes())
    runtime = json.loads((HERE.parent / 'runtime-20261222/inputs.json').read_bytes())
    print(json.dumps(plan(inventory, runtime, args.archives), indent=2))
