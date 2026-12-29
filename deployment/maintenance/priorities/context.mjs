// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Counts only. Keep the existing mail recipients, escalation and alert fingerprint.
import { readFileSync } from 'node:fs';
import { acceptedReview } from '../report-health.mjs';

const file = '/var/lib/utilibre-priorities/security-priorities.json';
const incomplete = ['Security priorities unavailable or out of date. Inspect the separate report and the raw queue.'];

// Keep raw package counts separate from the workload after time-limited reviews.
export function reviewCounts(queue, now = Date.now()) {
  if (!Array.isArray(queue?.items) || !queue.items.length) {
    return ['Security queue unavailable or empty. Check scan coverage before drawing conclusions.'];
  }
  const raw = queue.items;
  const pending = raw.filter(row => !acceptedReview(row, now));
  const overdue = pending.filter(row => Date.parse(row.reviewBy) < now).length;
  function counts(rows) {
    const critical = rows.filter(row => row.severity === 'CRITICAL').length;
    const high = rows.filter(row => row.severity === 'HIGH').length;
    return `${rows.length} package/target records including ${critical} critical and ${high} high`;
  }
  const coverage = queue.status === 'current' ? '' : 'Coverage is incomplete. ';
  return [
    `${coverage}The raw queue contains ${counts(raw)}.`,
    `Awaiting review — ${counts(pending)}. Past the review deadline — ${overdue}.`,
  ];
}

function receiptsMatch(items, receipts, now) {
  const keys = new Set();
  const expected = new Map();
  for (const row of items) {
    if (!/^[a-f0-9]{64}$/.test(row?.key) || keys.has(row.key)) return false;
    keys.add(row.key);
    if (acceptedReview(row, now)) expected.set(row.key, row.decision.expiresAt);
  }
  for (const receipt of receipts) {
    if (!expected.has(receipt?.key) || expected.get(receipt.key) !== receipt.expires) return false;
    expected.delete(receipt.key);
  }
  return expected.size === 0;
}

export function summary(queue, report, now = Date.now()) {
  const recent = time => {
    const elapsed = now - Date.parse(time);
    return elapsed >= 0 && elapsed < 36 * 3600000;
  };
  const age = now - Date.parse(report?.generated);
  const c = report?.counts;
  const evidence = report?.evidence;
  if (!queue || queue.status !== 'current' || report?.schema !== 1 || report.complete !== true ||
      report.scanDate !== queue.scanDate || report.queueDate !== queue.date ||
      report.kev?.state !== 'current' || !(age >= 0 && age < 24 * 3600000) ||
      !recent(report.kev.retrieved) || !recent(queue.scanDate) || !recent(queue.date) ||
      !Array.isArray(queue.items) || !queue.items.length || !Array.isArray(report.receipts) ||
      !receiptsMatch(queue.items, report.receipts, now) ||
      !evidence || !c || c.raw !== queue.items.length || c.pending + report.receipts.length !== c.raw ||
      !Array.isArray(report.sharedWork) || !Array.isArray(report.directMatches) ||
      ![...Object.values(c), ...Object.values(evidence)].every(n => Number.isSafeInteger(n) && n >= 0)) {
    return incomplete;
  }
  const exact = (evidence['key-and-digest'] ?? 0) + (evidence['role-and-key'] ?? 0);
  const changed = (evidence['check-binding'] ?? 0) + (evidence['missing-or-changed'] ?? 0);
  const change = report.lastScanChange;
  return [
    ...(Array.isArray(change?.entered) && Array.isArray(change?.left)
      ? [`Since the prior complete scan, ${change.entered.length} advisory IDs entered review and ${change.left.length} left. This includes scope and decision changes.`]
      : []),
    `CISA KEV direct CVE matches across all severities: ${report.directMatches.length} records, ${c.kevPending ?? 0} pending. Check applicability and aliases.`,
    `Open high records: ${c.HIGH ?? 0}. Distinct advisory IDs: ${c.highIds}. ${c.HIGHOverdue ?? 0} past review date, ${c.HIGHOverdueWithFix ?? 0} of those with a listed fix.`,
    `Shared package work: ${report.sharedWork.length} groups. Each target still needs its own release checks.`,
    `Evidence: ${exact} key and digest matches, ${changed} changes or binding gaps. All other records need separate evidence checks. No review extended.`,
    `Private operator report: ${file}`,
  ];
}

export function priorityContext(queue) {
  try {
    return summary(queue, JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return incomplete;
  }
}
