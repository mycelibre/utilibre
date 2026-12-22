# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Compare a pinned SQLite layer and its parent. No release authority."""
from collections import Counter
from datetime import datetime, timezone
import importlib.util
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
PARENTS = {
    '13ft-app': ('b11055d2f5d97b3e041ca2a2917e71ac7f34088d4d5ff3a12fb3b8bedf7f4853', '65534:65534'),
    'expanded-breezewiki': ('eb2610303499dfc9f9b9e45b8a0ddb0aa5942e8654b4e1f0062fbc53158aea6c', '1000:1000'),
    'priviblur-priviblur': ('7fe91e3ef062d9b456e5cb2995252edb8f92881dccceb9b4e49bf53e32213f4b', '1000:1000'),
    'unfurl-app': ('2687c393f94b9da40569a00cb36631f20e5af06e41b0f6015e997e12cf349003', '65532:65532'),
    'family-chess-app': ('308a204267822c981d2adfea66713f0da6ec63306bc6ef6eeb661354bf1cfdbb', '10001:10001'),
    'beaverhabits-app': ('4f5563405d74b07a7d30825687d250a8df23385f4c876e8da0b3e11680764bde', '1000:1000'),
    'trip-app': ('bea6e6637c2aa0b6fa41c85268b18d0f516337975c9ff717e25a07b6330112bf', '1000:1000'),
    'pack-forms-app': ('a3f852ff676b85de7468a636bfb398e1d9e3598aaa367d233f145fcbb9ce7e11', '4002:4002'),
}
ADVISORIES = {'CVE-2026-154739', 'CVE-2026-154740'}


def check_version_delta(delta, versions=None):
    if versions is None:
        versions = {'libsqlite3-0': ('3.54.1-2', '3.54.1-2+utilibre1')}
    if not versions:
        raise ValueError('Missing SQLite package versions')
    original = delta['noLongerDetected']
    for package in versions:
        codes = {row['VulnerabilityID'] for row in original
                 if row['Severity'] == 'HIGH' and row['PkgName'] == package}
        if not ADVISORIES <= codes:
            raise ValueError('Advisory coverage changed, review both raw scans')
    expected = Counter()
    for row in original:
        package = row['PkgName']
        if package not in versions or row['Type'] != 'debian':
            raise ValueError('Unexpected change outside the pinned SQLite build')
        before, after = versions[package]
        if before == after or row['InstalledVersion'] != before:
            raise ValueError('Unexpected SQLite version')
        expected[json.dumps(dict(row, InstalledVersion=after), sort_keys=True)] += 1
    observed = Counter(json.dumps(row, sort_keys=True) for row in delta['newlyDetected'])
    if observed != expected:
        raise ValueError('Advisory, package, severity or multiplicity changed')
    return len(original)


def staged_versions(role, old, new, inventory):
    """Match the exact config pair and all added layers, including minimal images."""
    if inventory['schemaVersion'] != 1 or inventory['authorizesRelease'] is not False:
        raise ValueError('Unexpected staging inventory')
    pin = inventory['images'][role]
    old_config = old['ImageConfig']['config']
    if (old['ImageID'] != pin['parentConfig'] or new['ImageID'] != pin['candidateConfig']
            or not pin['addedLayers'] or new['DiffIDs'] != old['DiffIDs'] + pin['addedLayers']
            or old_config != new['ImageConfig']['config'] or old_config['User'] != pin['user']):
        raise ValueError('SQLite staging image identity or configuration changed')
    versions = {}
    for key in pin['profiles']:
        row = inventory['profiles'][key]
        package = 'sqlite3' if key == 'cli' else 'libsqlite3-0'
        if package in versions or row['archive'] != f"{package}_{row['version']}_amd64.deb":
            raise ValueError('Ambiguous package in staging inventory')
        versions[package] = row['originalVersion'], row['version']
    if 'libsqlite3-0' not in versions:
        raise ValueError('Missing SQLite library')
    if 'sqlite3' in versions and versions['sqlite3'] != versions['libsqlite3-0']:
        raise ValueError('SQLite shell and library versions differ')
    return versions


def inspect(role, before, after):
    sys.path.insert(0, str(HERE.parent / 'shadow-20261216'))
    from check_pair import check_images
    scripts = HERE.parents[2] / 'scripts'
    sys.path.insert(0, str(scripts))
    spec = importlib.util.spec_from_file_location('assessment', scripts / 'assess-repair-candidate.py')
    adapter = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(adapter)
    reports, configs = [], []
    for path in (before, after):
        info = adapter.inspect_assessment(path)
        completed = datetime.fromisoformat(info['completedAt'].replace('Z', '+00:00'))
        age = (datetime.now(timezone.utc) - completed).total_seconds()
        report = adapter.read_json(path)
        if (info['expectedType'] != 'image' or info['freshness'] != 'fresh' or
                not 0 <= age < 86400 or report['context'] != 'refreshed' or
                report['adapterSha256'] != adapter.sha256(spec.origin)):
            raise ValueError('Need recent matched assessments from the current offline adapter')
        reports.append(report)
        configs.append(adapter.read_json(path.parent / 'raw.json')['Metadata'])
    versions = None
    if role in PARENTS:
        parent, user = PARENTS[role]
        check_images(*configs, 'sha256:' + parent, user)
    else:
        inventory = adapter.read_json(HERE / 'inputs.json')
        versions = staged_versions(role, *configs, inventory)
    count = check_version_delta(adapter.compare(*reports), versions)
    return dict(role=role, original=configs[0]['ImageID'], candidate=configs[1]['ImageID'],
                snapshot=reports[0]['snapshotSha256'], continuingVersionChanges=count,
                removedMatches=0, releaseApproval=False)


if __name__ == '__main__':
    print(json.dumps(inspect(sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])), sort_keys=True))
