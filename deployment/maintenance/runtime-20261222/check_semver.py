# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Recheck offline image pairs for the December semver update."""
from collections import Counter
from datetime import datetime, timezone
import importlib.util
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ADVISORY = 'CVE-2026-137201'


def check_layer(pin, before, after):
    layer = pin['semverLayer']
    if (before['ImageID'] != layer['parentConfig'] or
            after['ImageID'] != layer['candidateConfig'] or
            after['DiffIDs'] != before['DiffIDs'] + [layer['addedLayer']] or
            before['ImageConfig']['config'] != after['ImageConfig']['config']):
        raise ValueError('Unexpected image configuration or layer change')


def check_delta(pin, delta):
    expected = Counter()
    for path, entry in pin['semver'].items():
        if not path.startswith('/') or not path.endswith('/node_modules/semver'):
            raise ValueError('Unexpected package path')
        expected[path[1:] + '/package.json', entry['version']] += 1
    if not expected or delta['newlyDetected']:
        raise ValueError('Missing pins or new scanner findings')
    observed = Counter()
    for row in delta['noLongerDetected']:
        if (row['VulnerabilityID'] != ADVISORY or row['PkgName'] != 'semver' or
                row['Type'] != 'node-pkg' or row['Severity'] != 'MEDIUM'):
            raise ValueError('Unexpected scanner change')
        observed[row['PkgPath'], row['InstalledVersion']] += 1
    if observed != expected:
        raise ValueError('Expected exactly one removed finding per pinned path')
    return sum(observed.values())


def inspect(role, before, after):
    scripts = HERE.parents[2] / 'scripts'
    sys.path.insert(0, str(scripts))
    spec = importlib.util.spec_from_file_location('assessment', scripts / 'assess-repair-candidate.py')
    adapter = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(adapter)
    pin = adapter.read_json(HERE / 'inputs.json')['images'][role]
    reports, configs = [], []
    for path in (before, after):
        info = adapter.inspect_assessment(path)
        report = adapter.read_json(path)
        completed = datetime.fromisoformat(info['completedAt'].replace('Z', '+00:00'))
        age = (datetime.now(timezone.utc) - completed).total_seconds()
        if (info['expectedType'] != 'image' or info['freshness'] != 'fresh' or
                not 0 <= age < 86400 or report['context'] != 'refreshed' or
                report['adapterSha256'] != adapter.sha256(spec.origin)):
            raise ValueError('Need recent matched assessments from the current offline adapter')
        configs.append(adapter.read_json(path.parent / 'raw.json')['Metadata'])
        reports.append(report)
    check_layer(pin, *configs)
    removed = check_delta(pin, adapter.compare(*reports))
    return dict(role=role, snapshot=reports[0]['snapshotSha256'], removedOccurrences=removed,
                remainingOccurrences=len(reports[1]['findings']), releaseApproval=False)


if __name__ == '__main__':
    print(json.dumps(inspect(sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])), sort_keys=True))
