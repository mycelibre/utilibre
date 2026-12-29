# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Read-only assessment of the existing scanner queue. Writes one private report."""
import argparse
from collections import Counter, defaultdict, namedtuple
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import stat
import subprocess

ROOT = Path('/var/lib/utilibre-maintenance')
FEED = Path('/var/lib/utilibre-kev/catalog.json')
SEVERITY = ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')
FIELDS = ('id', 'package', 'installed', 'fixed', 'severity', 'type', 'scope', 'url')
# Match explicit, pinned local JSON references only. Never run commands from a rationale.
REFERENCE = re.compile(r'/var/lib/utilibre-maintenance/([A-Za-z0-9._/-]{1,250}\.json) SHA256 ([a-f0-9]{64})\b')
ACCEPTED = {'mitigated', 'not-affected'}
PackageBinding = namedtuple('PackageBinding', ['record'])


def date(value):
    result = datetime.fromisoformat(value)
    if result.tzinfo is None:
        raise ValueError('Timestamp requires timezone')
    return result


def finding_key(row):
    return sha256('\n'.join(row[k] for k in ('artifact', 'id', 'package', 'installed')).encode()).hexdigest()


def read_kev(path, now):
    try:
        feed = json.loads(path.read_bytes())
        ids = set(feed['ids'])
        if (len(ids) != len(feed['ids']) or len(ids) < 1000 or
                not all(re.fullmatch(r'CVE-[0-9]{4}-[0-9]{4,}', key) for key in ids)):
            raise ValueError('Invalid KEV cache')
        age = now - date(feed['retrieved'])
        issued = now - date(feed['released'])
        if min(age, issued) < -timedelta(minutes=5):
            raise ValueError('Future KEV timestamp')
        stale = age > timedelta(hours=36) or issued > timedelta(days=14)
        return {'state': 'stale' if stale else 'current', 'released': feed['released'],
                'retrieved': feed['retrieved']}, ids
    except (ValueError, KeyError, TypeError, OSError):
        return {'state': 'unavailable'}, set()


def read_receipt(root, relative):
    # Traverse beneath the private directory, refusing symlinks, devices and writable files.
    parts = relative.split('/')
    if any(part in ('', '.', '..') for part in parts) or not relative.endswith('.json'):
        raise ValueError('Unsafe evidence path')
    directory = os.open(root, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in parts[:-1]:
            child = os.open(part, os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=directory)
            os.close(directory)
            directory = child
        fd = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
        with os.fdopen(fd, 'rb') as stream:
            info = os.fstat(fd)
            if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or info.st_mode & 0o022
                    or info.st_size > 8 * 1024**2):
                raise ValueError('Unsafe receipt')
            data = stream.read(info.st_size + 1)
            if len(data) != info.st_size:
                raise ValueError('Receipt size changed')
            return data
    finally:
        os.close(directory)


def matches_binding(entry, row):
    # Older bindings keep severity outside the stable finding key.
    if not isinstance(entry, dict) or not isinstance(entry.get('package'), dict):
        return False
    package = entry['package']
    identity = [row.get(k) for k in ('id', 'package', 'installed', 'severity', 'type', 'fixed')]
    return (row['scope'] == 'runtime-image' and row['containers'] == [entry.get('role')]
            and entry.get('artifact') == row['artifact'] and entry.get('identity') == identity
            and package.get('version') == row['installed'] and package.get('issues') == {}
            and isinstance(package.get('proof'), str)
            and re.fullmatch('[a-f0-9]{64}', package['proof']) is not None)


def index_receipt(raw, relative=''):
    body = json.loads(raw)
    if not isinstance(body, dict):
        return {}, set()
    if (Path(relative).name == 'bindings.json' and 'byKey' not in body
            and any(re.fullmatch('[a-f0-9]{64}', key) for key in body)):
        return {key: PackageBinding(entry) for key, entry in body.items()}, set()
    index, packages = {}, set()
    for key, entry in body.get('byKey', {}).items():
        if isinstance(entry, dict):
            index[key] = entry.get('identity') or {
                k: entry.get(k) for k in ('id', 'artifact', 'installed', 'package', 'role')}
    services = body.get('services')
    for item in services.values() if isinstance(services, dict) else ():
        if not isinstance(item, dict):
            continue
        live = item.get('live')
        if not isinstance(live, dict) or live.get('mismatch') != []:
            continue
        for package, record in item.get('versions', {}).items():
            if isinstance(record, dict) and record.get('manifest'):
                packages.add((live.get('immutable'), package, record.get('version')))
    return index, packages


class Receipts:
    def __init__(self, root):
        self.root = root
        self.cache = {}
        self.remaining = 96 * 1024**2

    def evidence(self, row):
        matches = REFERENCE.findall(row['decision']['reason'])
        if not matches:
            return 'manual'
        state = 'digest-only'
        for position, (path, digest) in enumerate(matches):
            if path not in self.cache:
                try:
                    if len(self.cache) >= 256 or self.remaining <= 0:
                        return 'limit'
                    raw = read_receipt(self.root, path)
                    self.remaining -= len(raw)
                    self.cache[path] = (sha256(raw).hexdigest(), *index_receipt(raw, path))
                except (ValueError, OSError, RecursionError, TypeError, AttributeError):
                    self.cache[path] = (None, {}, set())
            observed, index, packages = self.cache[path]
            if digest != observed:
                return 'missing-or-changed'
            # Later references often belong to earlier images. They cannot
            # establish this key's identity, but their digests still matter.
            if position or not index:
                continue
            entry = index.get(row['key'])
            if entry is None and (row['artifact'], row['package'], row['installed']) in packages:
                state = 'package-only'
            elif isinstance(entry, PackageBinding):
                state = 'role-and-key' if matches_binding(entry.record, row) else 'check-binding'
            elif isinstance(entry, dict) and entry.get('role') in row['containers'] and all(
                    entry.get(k) == row[k] for k in ('id', 'artifact', 'installed', 'package')):
                state = 'role-and-key'
            elif entry in ([row.get(k) for k in FIELDS], [row.get(k) for k in FIELDS[:-1]]):
                state = 'key-and-digest'
            else:
                state = 'check-binding'
        return state


def command(*args):
    return subprocess.check_output(args, timeout=25, text=True, stderr=subprocess.PIPE).splitlines()


def observe():
    ids = command('/usr/bin/docker', 'ps', '--no-trunc', '--quiet')
    if not ids or not all(re.fullmatch('[a-f0-9]{64}', i) for i in ids):
        raise ValueError('Container inventory unavailable')
    fmt = '{{.Name}} {{.Image}} {{.State.Running}} {{json .NetworkSettings.Ports}}'
    lines = command('/usr/bin/docker', 'inspect', '--type', 'container', '--format', fmt, *ids)
    roles = defaultdict(set)
    ports = set()
    for line in lines:
        name, image, running, bindings = line.split(' ', 3)
        if running != 'true':
            raise ValueError('Container changed during check')
        roles[image].add(name.lstrip('/'))
        if any(json.loads(bindings or '{}').values()):
            ports.add(image)
    if len(ids) != sum(map(len, roles.values())):
        raise ValueError('Incomplete container inventory')
    packages = set()
    for line in command('/usr/bin/dpkg-query', '-W', '-f=${Package}\\t${Version}\\t${db:Status-Status}\\n'):
        package, version, status = line.split('\t')
        if status == 'installed':
            packages.add((package, version))
    return roles, ports, packages


def runtime(row, observed):
    roles, ports, packages = observed
    if row['scope'] == 'runtime-image':
        if not row['containers'] or roles.get(row['artifact']) != set(row['containers']):
            return 'drift'
        # Docker bindings are a routing clue only. Never infer Internet reachability.
        return 'host-port' if row['artifact'] in ports else 'other-image'
    if row['scope'] == 'host-os':
        return 'host' if (row['package'], row['installed']) in packages else 'drift'
    if row['scope'] == 'host-running-kernel':
        return 'kernel-scan'
    return 'source-or-mount'


def accepted(row, now):
    decision = row.get('decision') or {}
    if row['status'] not in ACCEPTED or decision.get('status') != row['status'] or decision.get('key') != row['key']:
        return False
    try:
        expiry, reviewed = date(decision['expiresAt']), date(decision['reviewedAt'])
        return reviewed <= now < expiry <= reviewed + timedelta(days=30)
    except (KeyError, ValueError, TypeError):
        return False


def review_status(row, now):
    # Queue records retain the original review. Report its effective state
    # at assessment time, including between scheduled queue rebuilds.
    if row['status'] in ACCEPTED and not accepted(row, now):
        return 'needs-review'
    return row['status']


def coverage(scan, queue, roles, now):
    problems = []
    age = now - date(queue['scanDate'])
    if (queue['status'] != 'current' or scan['status'] != 'checked' or scan['completedAt'] != queue['scanDate']
            or age < timedelta(0) or age > timedelta(hours=36)):
        problems.append('incomplete, stale or mismatched scan')
    images = scan['images']
    if (not images or len(images) != scan.get('expectedImages') or
            {i['id']: set(i['containers']) for i in images} != roles):
        problems.append('running images or roles changed')
    if not any(t.get('scope') == 'host-running-kernel' for t in scan['sources']):
        problems.append('missing kernel assessment')
    targets = [(i, i['id'], 'runtime-image') for i in images]
    targets += [(s, s['name'], s.get('scope', 'source-lock')) for s in scan['sources']]
    targets.append((scan['host'], 'host-dpkg', 'host-os'))
    expected = {}
    for target, name, scope in targets:
        if target['status'] != 'checked':
            problems.append('unverified targets')
            continue
        artifact = name + ('@sha256:' + target['sha256'] if target.get('sha256') else '')
        for f in target['findings']:
            key = finding_key(dict(f, artifact=artifact))
            expected.setdefault(key, (scope, f['severity'], f.get('fixed')))
    rows = {r['key']: (r['scope'], r['severity'], r.get('fixed')) for r in queue['items']}
    if not rows or rows != expected or len(rows) != len(queue['items']):
        problems.append('raw observations and ledger differ')
    return sorted(set(problems))


def openssh_observation():
    # Only public package and binary metadata. No SSH connections, keys or settings.
    try:
        version = command('/usr/bin/dpkg-query', '-W', '-f=${Version}', 'openssh-server-gssapi')[0]
        pid = command('/usr/bin/systemctl', 'show', '-p', 'MainPID', '--value', 'ssh.service')[0]
        if not pid.isdigit() or int(pid) <= 1:
            return 'manual'
        process = Path('/proc') / pid
        if not (process / 'exe').samefile('/usr/sbin/sshd'):
            return 'binary changed'
        glibc = any(line.endswith('/libc.so.6') for line in (process / 'maps').read_text().splitlines())
        if (glibc and version == '1:10.6p2-1~bpo13+1' and
                not command('/usr/bin/dpkg', '--verify', 'openssh-server-gssapi', 'openssh-common', 'openssh-sftp-server')):
            return '10.6p2 and glibc observed, package checks passed, review required'
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        pass
    return 'manual'


def assess(scan, queue, observed, kev, receipts, now):
    catalog, ids = kev
    problems = coverage(scan, queue, observed[0], now)
    grouped, batches = defaultdict(list), defaultdict(list)
    checks, matches = [], []
    counts, records, weekdays = Counter(), Counter(), Counter()
    dimensions = {s['id']: (s.get('os') or {}) for s in scan['images']}
    for row in queue['items']:
        key, severity, advisory = row['key'], row['severity'], row['id']
        if key != finding_key(row) or severity not in SEVERITY:
            raise ValueError('Invalid finding identity or severity')
        counts['raw'] += 1
        counts['raw' + severity] += 1
        observed_as = runtime(row, observed)
        if observed_as == 'drift':
            counts['drift'] += 1
        records[observed_as] += 1
        is_kev = advisory in ids
        status = review_status(row, now)
        if is_kev:
            matches.append(dict(key=key, id=advisory, package=row['package'], status=status,
                                runtime=observed_as, installed=row['installed'], scope=row['scope']))
        if status in ACCEPTED:
            decision = row['decision']
            expiry = date(decision['expiresAt'])
            state = receipts.evidence(row)
            checks.append(dict(key=key, expires=decision['expiresAt'], evidence=state, runtime=observed_as,
                               conditional=bool(decision.get('condition'))))
            if expiry <= now + timedelta(days=7):
                weekdays[expiry.date().isoformat()] += 1
            counts[row['status']] += 1
            if severity == 'CRITICAL':
                counts['critical' + row['status']] += 1
            continue
        if row['status'] in ACCEPTED:
            counts['expiredOrInvalid'] += 1
        overdue = date(row['reviewBy']) < now
        fixed = bool(row.get('fixed'))
        counts['pending'] += 1
        counts[severity] += 1
        counts['withFix'] += int(fixed)
        counts[severity + 'WithFix'] += int(fixed)
        counts[severity + 'Overdue'] += int(overdue)
        counts[severity + 'OverdueWithFix'] += int(overdue and fixed)
        if row['status'] == 'confirmed':
            counts['confirmed'] += 1
        if is_kev:
            counts['kevPending'] += 1
        grouped[advisory].append((row, observed_as, overdue))
        # Share preparation only for the same package version and distribution.
        # Each image, mount and host keeps a different finding and release gate.
        os_info = dimensions.get(row['artifact'], {})
        batch = (row['scope'], row['type'], os_info.get('family'), os_info.get('name'),
                 row['package'], row['installed'])
        batches[batch].append(row)
    if counts['drift']:
        problems.append('package or container drift')
    counts['distinct'] = len({v['id'] for v in queue['items']})
    counts['pendingIds'] = len(grouped)
    groups = []
    for advisory, entries in grouped.items():
        rows = [e[0] for e in entries]
        severity = min((i['severity'] for i in rows), key=SEVERITY.index)
        groups.append(dict(id=advisory, severity=severity, kev=advisory in ids,
                           confirmed=any(i['status'] == 'confirmed' for i in rows),
                           earliest=min(i['reviewBy'] for i in rows),
                           overdue=sum(e[2] for e in entries), signals=sorted({e[1] for e in entries}),
                           listed=sum(bool(i['fixed']) for i in rows),
                           packages=sorted({i['package'] for i in rows}),
                           keys=sorted(i['key'] for i in rows)))
    groups.sort(key=lambda g: (not g['kev'], not g['confirmed'], SEVERITY.index(g['severity']),
                               not g['listed'], not g['overdue'],
                               not set(g['signals']).intersection({'host-port', 'host', 'kernel-scan'}),
                               -len(g['keys']), g['earliest'], g['id']))
    work = []
    for (scope, kind, family, version, package, installed), rows in batches.items():
        targets = {v['artifact'] for v in rows}
        if len(targets) < 2:
            continue
        work.append(dict(scope=scope, type=kind, family=family, osVersion=version,
                         package=package, installed=installed, targets=len(targets),
                         severe=sum(v['severity'] in ('HIGH', 'CRITICAL') for v in rows),
                         fixes=sorted({v['fixed'] for v in rows if v.get('fixed')}),
                         advisories=sorted({v['id'] for v in rows}), keys=sorted(v['key'] for v in rows)))
    work.sort(key=lambda b: (-b['severe'], -b['targets'], b['package']))
    checks.sort(key=lambda r: (r['expires'], r['key']))
    counts['highIds'] = len({i['id'] for i in queue['items'] if i['severity'] == 'HIGH' and not accepted(i, now)})
    evidence = Counter(e['evidence'] for e in checks)
    return dict(schema=1, generated=now.isoformat(), scanDate=queue['scanDate'], queueDate=queue['date'],
                complete=not problems and catalog['state'] == 'current', issues=sorted(set(problems)),
                kev=catalog, directMatches=matches, counts=dict(counts), groups=groups,
                expiryUTC=dict(sorted(weekdays.items())), recordsByRuntime=dict(records),
                evidence=dict(evidence), receipts=checks, sharedWork=work, authorizesRelease=False)


def movement(previous, current):
    """Compare two complete scans, never infer fixes from a disappearing key."""
    if not previous or not current['complete'] or not previous.get('complete'):
        return None
    if previous.get('schema') != 1 or previous['scanDate'] > current['scanDate']:
        return None
    if previous['scanDate'] == current['scanDate']:
        return previous.get('lastScanChange')
    old = {g['id'] for g in previous['groups']}
    new = {g['id'] for g in current['groups']}
    return dict(previousScan=previous['scanDate'], entered=sorted(new-old), left=sorted(old-new),
                countsBefore=previous['counts'], countsAfter=current['counts'])


def generate(root=ROOT, feed=FEED, output=Path('/var/lib/utilibre-priorities'), *, preview=False):
    scan_file, queue_file = root / 'security.json', root / 'security-queue.json'
    scan_raw, queue_raw = scan_file.read_bytes(), queue_file.read_bytes()
    queue, scan = json.loads(queue_raw), json.loads(scan_raw)
    now = datetime.now(timezone.utc)
    observed = observe()
    report = assess(scan, queue, observed, read_kev(feed, now), Receipts(root), now)
    if any(v['id'] == 'CVE-2026-123158' and v['scope'] == 'host-os' for v in report['directMatches']):
        report['hostOpenSSH'] = openssh_observation()
    if scan_raw != scan_file.read_bytes() or queue_raw != queue_file.read_bytes() or observed != observe():
        raise ValueError('Scan, queue or installed workload changed during verification')
    report['queueSha256'] = sha256(queue_raw).hexdigest()
    report['scanSha256'] = sha256(scan_raw).hexdigest()
    if not preview:
        current = output / 'security-priorities.json'
        try:
            prior = json.loads(current.read_bytes())
            report['lastScanChange'] = movement(prior, report)
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            report['lastScanChange'] = None
        temp = output / 'security-priorities.next'
        temp.write_text(json.dumps(report, separators=(',', ':')) + '\n')
        temp.replace(current)
    print(json.dumps({k: report[k] for k in ('complete', 'issues', 'counts', 'evidence', 'expiryUTC')}))
    if not report['complete']:
        raise SystemExit(1)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('--preview', action='store_true',
                        help='Check the current workload and print the summary without writing the report.')
    args = parser.parse_args(argv)
    generate(preview=args.preview)


if __name__ == '__main__':
    os.umask(0o077)
    main()
