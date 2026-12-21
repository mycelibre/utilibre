// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// A homepage heartbeat cannot tell whether the reader delivered a post.
// Read only aggregate counters already emitted by delivery_metrics.
import {execFileSync} from 'node:child_process';
import {readFileSync, statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const categories = ['limited', 'missing', 'denied', 'unavailable', 'other'];
const fields = ['posts_fresh', 'posts_cached', 'posts_stale', 'posts_failed',
  ...categories.map(name => 'failure_' + name)];
const metadata = ['attempted', 'valid_data', 'rate_limited', 'denied', 'failed',
  'other_response', 'suppressed_cooldown', 'suppressed_budget', 'suppressed_unavailable'];

function counters(date, names, run) {
  const reply = run('docker', ['exec', 'utilibre-kittygram-cache-1', 'valkey-cli',
    '--raw', 'HMGET', 'kg:delivery:' + date.replaceAll('-', ''), ...names],
  {encoding: 'utf8', timeout: 5000, maxBuffer: 1024, stdio: ['ignore', 'pipe', 'pipe']});
  // Absent hash fields are blank. A missing hash must never look healthy.
  const values = reply.split('\n');
  if (values.pop() !== '' || values.length !== names.length ||
      !values.every(v => /^(?:[0-9]{1,12})?$/.test(v))) throw Error('Invalid counter reply');
  return values.map(Number);
}

// Metadata requests cover multiple routes. Local refusals never reach the provider.
export function metadataToday(now = Date.now(), run = execFileSync) {
  const date = new Date(now).toISOString().slice(0, 10);
  const unknown = {date, status: 'unknown'};
  try {
    const [attempted, valid, limited, denied, failed, other, cooldown, budget, unavailable] =
      counters(date, metadata.map(name => 'metadata_' + name), run);
    // Attempts and results increment separately. Missing outcomes can include in-flight calls.
    const unclassified = attempted - valid - limited - denied - failed - other;
    if (unclassified < 0 || !(attempted + cooldown + budget + unavailable)) return unknown;
    return {date, status: 'observed', attempted, outcomes: {valid, limited, denied, failed, other, unclassified},
      suppressed: {cooldown, budget, unavailable}};
  } catch {
    return unknown;
  }
}

export function postDelivery(now = Date.now(), run = execFileSync) {
  const date = new Date(now - 86400000).toISOString().slice(0, 10);
  const unknown = {date, status: 'unknown'};
  try {
    const [fresh, cached, stale, failed, ...counts] = counters(date, fields, run);
    const total = fresh + cached + stale + failed;
    const unclassified = failed - counts.reduce((sum, count) => sum + count, 0);
    if (!total || unclassified < 0) return unknown;
    // Older counters and observations before a mid-day rollout lack details.
    const failures = Object.fromEntries(categories.map((name, i) => [name, counts[i]]));
    failures.unclassified = unclassified;
    // This is a review signal only. Stale posts are usable fallback copies.
    // Even a clean sample cannot certify profiles, media or upstream access.
    return {date, fresh, cached, stale, failed, total, failures,
      status: failed > total / 2 ? 'majority-failed' : 'observed'};
  } catch {
    return unknown;
  }
}

export function deliverySummary(report) {
  if (report.status === 'unknown') return 'Kittygram post delivery could not be measured for the previous UTC day.';
  const {date, fresh, cached, stale, failed, total, failures} = report;
  const result = report.status === 'majority-failed' ? 'Most requests failed.' :
    fresh === 0 ? 'No fresh delivery observed.' : '';
  return [
    `Kittygram posts on ${date} UTC had ${failed} failures in ${total} requests, with ${fresh} fresh, ${cached} cached and ${stale} stale deliveries.`,
    result,
    failed ? `Of the failures, ${failures.limited} were limited, ${failures.denied} denied, ${failures.unavailable} unavailable, ${failures.missing} missing and ${failures.other + failures.unclassified} other or unclassified.` : '',
  ].filter(Boolean).join(' ');
}

// Subtract a saved partial UTC day, then include each subsequent daily bucket
// once. An empty bucket or a restarted in-memory cache breaks continuity.
export function postDeliveryWindow(baseline, run = execFileSync, clock = Date.now) {
  const now = clock();
  const start = Date.parse(baseline?.time);
  const unknown = {status: 'unknown'};
  const day = 86400000;
  if (!Number.isFinite(start) || !Number.isSafeInteger(now) || now <= start ||
      now - start > 3 * day) return unknown;
  const first = Math.floor(start / day);
  const last = Math.floor(now / day);
  const keys = ['fresh', 'cached', 'stale', 'failed', 'total'];
  const detail = [...categories, 'unclassified'];
  const base = baseline.today;
  if (!base || base.date !== new Date(start).toISOString().slice(0, 10) ||
      !base.failures || !keys.every(k => Number.isSafeInteger(base[k]) && base[k] >= 0) ||
      !detail.every(k => Number.isSafeInteger(base.failures[k]) && base.failures[k] >= 0) ||
      !base.total || base.total !== base.fresh + base.cached + base.stale + base.failed ||
      base.failed !== detail.reduce((sum, k) => sum + base.failures[k], 0)) return unknown;
  const counts = Object.fromEntries(keys.map(k => [k, 0]));
  const failures = Object.fromEntries(detail.map(k => [k, 0]));
  const started = () => Date.parse(run('docker', ['inspect', '--format', '{{.State.StartedAt}}',
    'utilibre-kittygram-cache-1'], {encoding: 'utf8', timeout: 5000, maxBuffer: 128,
    stdio: ['ignore', 'pipe', 'pipe']}).trim());
  try {
    const boot = started();
    if (!Number.isFinite(boot) || boot > start) return unknown;
    for (let d = first; d <= last; d++) {
      const current = postDelivery((d + 1) * day, run);
      if (current.status === 'unknown') return unknown;
      for (const k of keys) counts[k] += current[k] - (d === first ? base[k] : 0);
      for (const k of detail) failures[k] += current.failures[k] - (d === first ? base.failures[k] : 0);
      if ([...Object.values(counts), ...Object.values(failures)].some(x => x < 0)) return unknown;
    }
    if (!counts.total || boot !== started() || Math.floor(clock() / day) !== last) return unknown;
    return {from: new Date(start).toISOString(), until: new Date(now).toISOString(),
      ...counts, failures, status: counts.failed > counts.total / 2 ? 'majority-failed' : 'observed'};
  } catch {
    return unknown;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  let report = {status: 'unknown'};
  if (!args.length) report = postDelivery();
  else if (args.length === 1 && args[0] === '--metadata') report = metadataToday();
  else if (args.length === 1 && args[0] === '--baseline') {
    const now = Date.now();
    const today = postDelivery(now + 86400000);
    if (today.status !== 'unknown' && today.date === new Date().toISOString().slice(0, 10)) {
      report = {time: new Date(now).toISOString(), today, status: 'observed'};
    }
  } else if (args.length === 2 && args[0] === '--since') {
    try {
      const file = statSync(args[1]);
      if (file.isFile() && file.size <= 4096) {
        report = postDeliveryWindow(JSON.parse(readFileSync(args[1], 'utf8')));
      }
    } catch { /* Never echo input data or filenames. */ }
  }
  console.log(JSON.stringify(report));
  process.exitCode = {observed: 0, 'majority-failed': 1, unknown: 2}[report.status];
}
