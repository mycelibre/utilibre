#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Prepare private Search Console reports. The CLI only reads a local ZIP.

The operator reader can supply a read-only API transport to collect(). No
credentials, network client, query data or raw response logging belong here.
"""
import argparse
import csv
from datetime import date, datetime, timedelta
import io
import json
import math
import os
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit
from zipfile import ZipFile

DAY = timedelta(days=1)
SITE = 'sc-domain:utilibre.org'
PORTAL = 'https://utilibre.org/'
DRAW = 'https://draw.utilibre.org/'
GUIDES = ('es/guias/abrir-con-utilibre', 'en/guides/open-with-utilibre',
          'en/guides/markdown-html-pdf', 'es/guias/curriculum-local')
CHECKS = (PORTAL + 'en/', *(PORTAL + path for path in GUIDES),
          'https://speed.utilibre.org/', 'https://speed.utilibre.org/es.html',
          DRAW + '?lang=es', DRAW + '?lang=en', 'https://glyphr.utilibre.org/')
# Performance rows only. Adding a public page here never expands CHECKS or
# authorizes URL Inspection, user-generated content or arbitrary parameters.
LANDING_GUIDES = (
    'en/guides/local-resume', 'es/guias/markdown-html-pdf',
    'en/guides/font-project', 'es/guias/proyecto-tipografia',
    'en/guides/code-to-3d', 'es/guias/codigo-a-3d',
    'en/guides/test-connection', 'es/guias/medir-conexion',
    'en/guides/shared-whiteboard', 'es/guias/pizarra-compartida',
    'en/guides/prepare-image', 'es/guias/preparar-imagen',
    'en/guides/file-transfer', 'es/guias/transferir-archivo',
)
# Keep in sync with the bilingual routes in portal/src/pages/task-index.ts.
# These paths are part of the public performance filter only.
TASK_PATHS = (
    'en/merge-pdf', 'es/unir-pdf', 'en/ocr-pdf', 'es/ocr-pdf',
    'en/create-qr-code', 'es/crear-codigo-qr', 'en/convert-files', 'es/convertir-archivos',
    'en/send-files', 'es/enviar-archivos', 'en/compress-pdf', 'es/comprimir-pdf',
    'en/split-pdf', 'es/dividir-pdf', 'en/compress-image', 'es/comprimir-imagen',
    'en/remove-photo-metadata', 'es/quitar-metadatos-foto',
    'en/draw-whiteboard', 'es/dibujar-en-pizarra',
)
WATCH = (*CHECKS, DRAW, *('https://www.utilibre.org/' + path for path in GUIDES),
         PORTAL, PORTAL + 'es/', 'https://redlib.utilibre.org/', 'https://jscad.utilibre.org/',
         'https://whiteboard.utilibre.org/', *(PORTAL + path for path in (*LANDING_GUIDES, *TASK_PATHS)))
RELEASES = (date(2026, 12, 17), date(2026, 12, 20), date(2026, 12, 22))
MAX_ZIP = 10 * 1024 * 1024
MAX_ROWS = 1000


def require(condition):
    if not condition:
        raise ValueError('Incomplete or invalid Search Console data')


def public_pages(targets):
    """Use only the already reviewed service origins and fixed public routes."""
    pages = set(WATCH)
    for target in targets['targets']:
        if target['type'] == 'http':
            origin = 'https://' + (urlsplit(target['url']).hostname or '') + '/'
            if re.fullmatch(r'https://(?:[a-z0-9-]+\.)?utilibre\.org/', origin):
                pages.add(origin)
    return pages


def metrics(clicks, impressions, position):
    require(all(type(n) in (float, int) and 0 <= n < 2**53 and int(n) == n
                for n in (clicks, impressions)))
    require(clicks <= impressions)
    if impressions:
        require(type(position) in (int, float) and math.isfinite(position) and position >= 1)
    else:
        require(position in (None, 0))
    return dict(clicks=int(clicks), impressions=int(impressions),
                ctr=clicks / impressions if impressions else None,
                position=position if impressions else None)


def combine(rows):
    count = sum(r['impressions'] for r in rows)
    weighted = sum(r['impressions'] * (r['position'] or 0) for r in rows)
    return metrics(sum(r['clicks'] for r in rows), count, weighted / count if count else None)


def summarize(days, start, end):
    rows = [days[(start + i * DAY).isoformat()] for i in range((end - start).days + 1)]
    return dict(start=start.isoformat(), end=end.isoformat(), **combine(rows))


def periods(days):
    end = date.fromisoformat(max(days))
    require(all((end - i * DAY).isoformat() in days for i in range(56)))
    return {name: summarize(days, end - (offset + length - 1) * DAY, end - offset * DAY)
            for name, length, offset in [('week', 7, 0), ('previousWeek', 7, 7),
                                         ('month', 28, 0), ('previousMonth', 28, 28)]}


def compare(windows):
    def changes(current, previous):
        return {key: current[key] - previous[key]
                if current[key] is not None and previous[key] is not None else None
                for key in ('clicks', 'impressions', 'ctr', 'position')}
    return {'7_days': changes(windows['week'], windows['previousWeek']),
            '28_days': changes(windows['month'], windows['previousMonth'])}


def aggregate_input(period):
    """One compatible input per period for report-search-aggregates.mjs."""
    return {'schemaVersion': 1, 'sources': [{
        'source': 'google-search-console',
        'window': dict(start=period['start'], end=period['end'], timeZone='America/Los_Angeles'),
        'coverage': {'scope': 'portal-property', 'limitations': [
            'Domain property including subdomains. Web search clicks do not measure completed tasks.']},
        'metrics': {k: period[k] for k in ('clicks', 'impressions')},
    }]}


def rows_by_key(rows, dimension, allowed):
    result = {}
    for key, counts in rows:
        if dimension == 'page':
            if key not in allowed:
                continue
        elif dimension == 'date':
            require(date.fromisoformat(key).isoformat() == key)
        else:
            require(dimension == 'country' and 1 <= len(key) <= 64 and key[0].isalpha()
                    and all(c.isalpha() or c in " ()&-.,’'" for c in key))
            key = 'Guatemala' if key.lower() == 'gtm' else key
        require(key not in result)
        result[key] = counts
    return dict(sorted(result.items(), key=lambda item: (-item[1]['impressions'], item[0])))


def snapshot(period, pages, countries):
    return {'start': period['start'], 'end': period['end'],
            'pages': pages, 'countries': countries,
            'positions4to15': [u for u, m in pages.items() if 4 <= (m['position'] or 0) <= 15],
            'lowCtr': [u for u, m in pages.items() if m['impressions'] >= 100 and m['ctr'] < .01]}


def csv_table(z, filename, header):
    entries = [info for info in z.infolist() if info.filename == filename]
    require(len(entries) == 1 and 0 < entries[0].file_size <= 2 * 1024 * 1024)
    with z.open(entries[0]) as data:
        reader = csv.reader(io.TextIOWrapper(data, encoding='utf-8-sig', newline=''), strict=True)
        require(next(reader, None) == header)
        for i, row in enumerate(reader):
            require(i < MAX_ROWS and len(row) == len(header))
            yield row


def from_zip(path, allowed):
    require(path.is_file() and path.stat().st_size <= MAX_ZIP)
    with ZipFile(path) as z:
        def table(name, header, dimension):
            fields = [header, 'Clicks', 'Impressions', 'CTR', 'Position']
            data = csv_table(z, name + '.csv', fields)
            return rows_by_key(((key, metrics(int(clicks), int(impressions), float(pos) if pos else None))
                                for key, clicks, impressions, _, pos in data), dimension, allowed)

        # No Queries.csv, device data, extracted files or extra search filters.
        filters = list(csv_table(z, 'Filters.csv', ['Filter', 'Value']))
        require(len(filters) == 2 and {f[0] for f in filters} == {'Search type', 'Date'}
                and dict(filters)['Search type'] in ('Web', 'Web (text-based)'))
        days = table('Chart', 'Date', 'date')
        windows = periods(days)
        require(len(days) == (date.fromisoformat(max(days)) - date.fromisoformat(min(days))).days + 1)
        full = {'start': min(days), 'end': max(days)}
        data = snapshot(full, table('Pages', 'Top pages', 'page'), table('Countries', 'Country', 'country'))
    return dict(source='export', windows=windows, changes=compare(windows),
                current=data, prior=None, inspections=None)


def inspect_url(post, url):
    response = post('searchconsole.googleapis.com', '/v1/urlInspection/index:inspect',
                    {'inspectionUrl': url, 'siteUrl': SITE, 'languageCode': 'en-US'})
    result = response['inspectionResult']['indexStatusResult']
    verdict = result.get('verdict')
    require(verdict in ('PASS', 'FAIL', 'NEUTRAL', 'PARTIAL', 'VERDICT_UNSPECIFIED'))
    expected = DRAW if url.startswith(DRAW) else url
    selected = result.get('googleCanonical')
    require(selected is None or isinstance(selected, str))
    crawled = result.get('lastCrawlTime')
    if crawled:
        require(crawled.endswith('Z'))
        crawled = datetime.fromisoformat(crawled.replace('Z', '+00:00')).date().isoformat()
    return {'verdict': verdict, 'lastCrawlUtc': crawled, 'canonical': 'unavailable' if not selected else
            ('expected' if selected == expected else 'different')}


def page_periods(rows, allowed, periods):
    """Aggregate only approved URLs. Keep daily page rows in memory for this call."""
    daily = {}
    for row in rows:
        url, day = row['keys']
        if url not in allowed:
            continue
        require(date.fromisoformat(day).isoformat() == day and
                periods[0]['start'] <= day <= periods[0]['end'])
        page = daily.setdefault(url, {})
        require(day not in page)
        page[day] = metrics(row['clicks'], row['impressions'], row['position'])

    def within(period):
        grouped = {}
        for url, days in daily.items():
            present = [v for k, v in days.items() if period['start'] <= k <= period['end']]
            if present:
                grouped[url] = combine(present)
        return rows_by_key(grouped.items(), 'page', allowed)

    return [within(period) for period in periods]


def collect(post, allowed, today, inspect=False):
    """Up to five analytics reads plus ten optional inspections. Never retry."""
    def analytics(dimension, start, end):
        dimensions = ['page', 'date'] if dimension == 'page' else [dimension]
        limit = {'date': 65, 'page': 28 * len(allowed), 'country': 300}[dimension]
        require(0 < limit <= 5000)
        body = dict(startDate=start, endDate=end, type='web', dataState='final',
                    dimensions=dimensions, rowLimit=limit)
        if dimension == 'page':
            # Group the apex separately to leave space for additional exact paths.
            require(allowed and all(url.startswith('https://') for url in allowed))
            apex = [re.escape(url[len(PORTAL):]) for url in sorted(allowed) if url.startswith(PORTAL)]
            patterns = [re.escape(url[8:]) for url in sorted(allowed) if not url.startswith(PORTAL)]
            if apex:
                patterns.append(re.escape(PORTAL[8:]) + '(' + '|'.join(apex) + ')')
            expression = '^https://(' + '|'.join(patterns) + ')$'
            require(len(expression) <= 4096)
            body['dimensionFilterGroups'] = [{'filters': [
                dict(dimension='page', operator='includingRegex', expression=expression)]}]
        result = post('www.googleapis.com', '/webmasters/v3/sites/sc-domain%3Autilibre.org/searchAnalytics/query',
                      body)
        rows = result.get('rows', [])
        require(isinstance(rows, list) and len(rows) <= limit and
                (rows or (dimension == 'page' and result.get('responseAggregationType') == 'byPage')))
        for row in rows:
            require(isinstance(row['keys'], list) and len(row['keys']) == len(dimensions)
                    and all(isinstance(k, str) for k in row['keys']))
        if dimension == 'page':
            return rows
        return rows_by_key(((r['keys'][0], metrics(r['clicks'], r['impressions'], r['position']))
                            for r in rows), dimension, allowed)

    start, end = (today - 65 * DAY).isoformat(), (today - DAY).isoformat()
    days = analytics('date', start, end)
    require(min(days) >= start and max(days) <= end)
    windows = periods(days)

    def breakdown(period, *weeks):
        bounds = period['start'], period['end']
        pages, *weekly = page_periods(analytics('page', *bounds), allowed, (period, *weeks))
        return snapshot(period, pages, analytics('country', *bounds)), weekly

    current, (week, previous) = breakdown(windows['month'], windows['week'], windows['previousWeek'])
    prior, _ = breakdown(windows['previousMonth'])
    return dict(source='api', asOf=today.isoformat(), windows=windows, changes=compare(windows),
                current=current, prior=prior, weeklyPages={'week': week, 'previousWeek': previous},
                inspections={url: inspect_url(post, url) for url in CHECKS} if inspect else None)


def release_context(windows):
    """Assess calendar coverage only. No inspection or indexing requests."""
    end = date.fromisoformat(windows['month']['end'])
    first = date.fromisoformat(windows['previousMonth']['start'])
    notes = []
    for release in RELEASES:
        if end <= release:
            notes.append(f'The data ends before the first full day after {release}.')
        elif first <= release:
            notes.append(f'The two 28-day periods include the {release} release or earlier dates.')
    earliest = RELEASES[-1] + 56 * DAY
    if end < earliest:
        notes.append(f'Two full 28-day periods after all releases require data through at least {earliest}.')
    else:
        notes.append('Both 28-day periods fall after the releases.')
    notes.append('For each page, start on the first complete Pacific day after its first confirmed recrawl. '
                 'If that date is unknown, the comparison cannot measure the release.')
    return notes


def render(report):
    def row(label, m):
        if not m:
            return f'| {label} | — | — | — | — |'
        ctr = '—' if m['ctr'] is None else f"{m['ctr']:.2%}"
        pos = '—' if m['position'] is None else f"{m['position']:.2f}"
        return f"| {label} | {m['clicks']:,} | {m['impressions']:,} | {ctr} | {pos} |"

    def table(label):
        return [f'| {label} | Clicks | Impressions | CTR | Avg. position |', '|---|---:|---:|---:|---:|']

    w = report['windows']
    current, prior = report['current'], report['prior']
    lines = ['# Utilibre · Google Search', '', '## Web search across the domain', '',
             'Search Console dates use Pacific time.', '', *table('Period')]
    for key in ('week', 'previousWeek', 'month', 'previousMonth'):
        m = w[key]
        lines.append(row(f"{m['start']} – {m['end']}", m))
    lines += ['', '### Change from the preceding period', '', *table('Period')]
    for label, delta in report['changes'].items():
        ctr = '—' if delta['ctr'] is None else f"{100 * delta['ctr']:+.2f} pp"
        pos = '—' if delta['position'] is None else f"{delta['position']:+.2f}"
        lines.append(f"| {label.replace('_', ' ')} | {delta['clicks']:+,} | {delta['impressions']:+,} | {ctr} | {pos} |")
    lines += ['', 'CTR changes are in percentage points (pp).']
    lines += ['', 'CTR uses total counts. Average position is weighted by impressions. A smaller number means a higher rank.',
              'A dash means unavailable. Clicks do not establish visits or completed tasks.', '',
              f"## Page and country data from {current['start']} through {current['end']}", '']
    if not prior:
        lines += ['These rows span the full export. It has no weekly breakdown by page or country.', '']
    else:
        lines += [f"Previous rows cover {prior['start']} through {prior['end']}.", '']
    lines += ['Only approved public landing pages appear. Google may omit rows.', '',
              '### Countries by impressions, including Guatemala', '', *table('Country')]
    for key in dict.fromkeys(['Guatemala', *list(current['countries'])[:8]]):
        lines.append(row(key, current['countries'].get(key)))
        if prior:
            lines.append(row('Previous', prior['countries'].get(key)))
    for title, keys in [('Positions 4–15, top ten by impressions', current['positions4to15'][:10]),
                        ('At least 100 impressions and CTR below 1%', current['lowCtr']),
                        ('Public landing pages and related guides', WATCH)]:
        lines += ['', '### ' + title, '', *table('Page')]
        for url in keys:
            lines.append(row(url, current['pages'].get(url)))
            if prior and keys == WATCH:
                lines.append(row('Previous', prior['pages'].get(url)))
        if not keys:
            lines.append(row('No matching rows', None))
    if report.get('weeklyPages'):
        weeks = report['weeklyPages']
        common = set(weeks['week']) & set(weeks['previousWeek'])
        lines += ['', '## Largest weekly changes on reviewed pages', '',
                  'Only URLs present in both weeks qualify. Omitted rows are unknown.',
                  'Page totals can differ from domain totals.', '',
                  '| Page | Previous impressions | Latest impressions | Change | Previous clicks | Latest clicks |',
                  '|---|---:|---:|---:|---:|---:|']
        def difference(url):
            return weeks['week'][url]['impressions'] - weeks['previousWeek'][url]['impressions']
        for url in sorted(common, key=lambda u: (-abs(difference(u)), u))[:12]:
            old, new = weeks['previousWeek'][url], weeks['week'][url]
            lines.append(f"| {url} | {old['impressions']} | {new['impressions']} | {difference(url):+} | "
                         f"{old['clicks']} | {new['clicks']} |")
        if not common:
            lines.append('| No comparable rows | — | — | — | — | — |')
        for name, title in [('previousWeek', 'Reported only in the previous week'),
                            ('week', 'Reported only in the latest week')]:
            unmatched = [(u, m) for u, m in weeks[name].items() if u not in common]
            if unmatched:
                lines += ['', '### ' + title, '',
                          'These are the figures for the week with data. Missing rows do not establish zero traffic.',
                          '', *table('Page')]
                lines.extend(row(url, counts) for url, counts in unmatched[:10])
    lines += ['', '## Release timing', '', *('- ' + note for note in release_context(w)),
              '', 'A change in the figures alone cannot establish cause.',
              '', '## Google index status', '']
    if report['inspections'] is None:
        lines.append('Unverified. Performance data cannot show which canonical Google selected.')
    else:
        lines += [f"Inspection date (Pacific time) {report['asOf']}", '',
                  '| URL | Verdict | Google canonical | Last crawl (UTC) |', '|---|---|---|---|']
        for url, result in report['inspections'].items():
            lines.append(f"| {url} | {result['verdict']} | {result['canonical']} | {result['lastCrawlUtc'] or '—'} |")
        lines += ['', 'Both draw.io language URLs are expected to consolidate to the editor root.']
    return '\n'.join(lines) + '\n'


def save_weekly(directory, report):
    """Atomically replace a private bundle of the data and its Markdown report."""
    require(directory.is_dir() and not directory.is_symlink() and directory.stat().st_mode & 0o077 == 0)
    require(shutil.disk_usage(directory).free >= 16 * 1024**2)
    # Keep one private bundle. A reader can regenerate the text from the same data.
    bundle = json.dumps({'data': report, 'markdown': render(report)}, allow_nan=False).encode()
    require(len(bundle) <= 1024**2)
    handle = tempfile.NamedTemporaryFile(dir=directory, delete=False)
    path = Path(handle.name)
    try:
        with handle:
            handle.write(bundle)
        os.replace(path, directory / 'weekly.json')
    finally:
        path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    parser.add_argument('--json', action='store_true')
    parser.add_argument('--aggregate', choices=['week', 'previousWeek', 'month', 'previousMonth'])
    args = parser.parse_args()
    targets = Path(__file__).resolve().parents[1] / 'deployment/community/external-kuma/targets.json'
    try:
        report = from_zip(args.export, public_pages(json.loads(targets.read_bytes())))
    except Exception:
        parser.exit(1, 'Cannot read a complete, unfiltered Web performance export.\n')
    if args.aggregate:
        print(json.dumps(aggregate_input(report['windows'][args.aggregate]), allow_nan=False))
    elif args.json:
        print(json.dumps(report, allow_nan=False))
    else:
        print(render(report), end='')


if __name__ == '__main__':
    main()
