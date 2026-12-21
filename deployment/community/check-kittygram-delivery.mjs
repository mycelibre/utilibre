// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// A homepage heartbeat cannot tell whether the reader delivered a post.
// Read only the previous UTC day's counters already emitted by delivery_metrics.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const categories = ['limited', 'missing', 'denied', 'unavailable', 'other'];
const fields = ['posts_fresh', 'posts_cached', 'posts_stale', 'posts_failed',
  ...categories.map(name => 'failure_' + name)];

export function postDelivery(now = Date.now(), run = execFileSync) {
  const date = new Date(now - 86400000).toISOString().slice(0, 10);
  const unknown = {date, status: 'unknown'};
  try {
    const reply = run('docker', ['exec', 'utilibre-kittygram-cache-1', 'valkey-cli',
      '--raw', 'HMGET', 'kg:delivery:' + date.replaceAll('-', ''), ...fields],
    {encoding: 'utf8', timeout: 5000, maxBuffer: 1024, stdio: ['ignore', 'pipe', 'pipe']});
    // Absent hash fields are blank. A missing hash must never look healthy.
    const values = reply.split('\n');
    if (values.pop() !== '' || values.length !== fields.length ||
        !values.every(v => /^(?:[0-9]{1,12})?$/.test(v))) return unknown;
    const [fresh, cached, stale, failed, ...counts] = values.map(Number);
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = postDelivery();
  console.log(JSON.stringify(report));
  process.exitCode = {observed: 0, 'majority-failed': 1, unknown: 2}[report.status];
}
