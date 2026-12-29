// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewCounts, summary } from './context.mjs';

const now = Date.parse('2026-12-22T23:15:00Z');
const stamp = new Date(now - 1000).toISOString();
const queue = {date: stamp, scanDate: stamp, status: 'current', items: [{key:'a'.repeat(64), reason: 'sensitive'}]};
const report = {
  schema: 1, queueDate: stamp, scanDate: stamp, complete: true, generated: stamp,
  kev: {state: 'current', retrieved: stamp}, sharedWork: [], directMatches: [{package: 'sensitive'}],
  receipts: [], evidence: {}, counts: {raw: 1, pending: 1, HIGH: 1, highIds: 1, HIGHOverdue: 1},
};

test('raw critical matches stay visible even when none await review', () => {
  const expiresAt = new Date(now + 1000).toISOString();
  const critical = (key,status) => ({key, status, severity: 'CRITICAL', reviewBy: stamp,
    decision: {key, status, reviewedAt: stamp, expiresAt}});
  const items = [critical('a'.repeat(64),'mitigated'), critical('b'.repeat(64),'not-affected'),
    {severity: 'HIGH', status: 'needs-review', reviewBy: stamp, package: 'sensitive'},
    {severity: 'LOW', status: 'confirmed', reviewBy: expiresAt}];
  const [raw, pending] = reviewCounts({...queue, items}, now);
  assert.match(raw, /4 package\/target records including 2 critical and 1 high/);
  assert.match(pending, /Awaiting review — 2 package\/target records including 0 critical and 1 high/);
  assert.match(pending, /Past the review deadline — 1\./);
  assert.doesNotMatch(raw + pending, /sensitive/);
  assert.match(reviewCounts({...queue, items}, now + 1000)[1], /2 critical and 1 high/);
});

test('missing and partial queues cannot imply a clean scan', () => {
  for (const data of [null, {}, {items: []}]) {
    assert.match(reviewCounts(data, now)[0], /unavailable/);
  }
  assert.match(reviewCounts({...queue, status: 'partial'}, now)[0], /Coverage is incomplete/);
});

test('operator context contains counts only and rejects stale or partial evidence', () => {
  const body = summary(queue, report, now).join(' ');
  assert.match(body, /Open high records: 1. Distinct advisory IDs: 1/);
  assert.doesNotMatch(body, /sensitive/);
  for (const change of [{complete: false}, {scanDate: 'other'}, {queueDate: 'other'},
    {receipts: [{expires: stamp}], counts: {raw: 1, pending: 0}}, {generated: 'bad'},
    {kev: {state: 'stale'}}, {counts: {...report.counts, HIGH: 'sensitive'}}]) {
    assert.match(summary(queue, {...report, ...change}, now)[0], /unavailable/);
  }
  assert.match(summary(queue, report, now + 86400000)[0], /unavailable/);
  assert.match(summary(null, null, now)[0], /unavailable/);
});

test('a summary requires every reviewed key and expiry once, even at equal totals',()=>{
  const keys=['a','b'].map(c=>c.repeat(64)),expires=new Date(now+60000).toISOString();
  const items=keys.map(key=>({key,severity:'HIGH',status:'mitigated',decision:{
    key,status:'mitigated',reviewedAt:stamp,expiresAt:expires,reason:'synthetic evidence only'}}));
  const q={...queue,items};
  const receipts=keys.map(key=>({key,expires}));
  const r={...report,receipts,counts:{raw:2,pending:0,highIds:0}};
  assert.match(summary(q,r,now).join(' '),/Open high records: 0/);
  for(const rows of [[receipts[0],receipts[0]],[receipts[1],{key:'c'.repeat(64),expires}],
    [receipts[0],{...receipts[1],expires:new Date(now+30000).toISOString()}]]){
    assert.match(summary(q,{...r,receipts:rows},now)[0],/unavailable/);
  }
  assert.match(summary(q,{...r,kev:{state:'current',retrieved:expires}},now)[0],/unavailable/);
  assert.match(summary({...q,scanDate:expires},{...r,scanDate:expires},now)[0],/unavailable/);
});

test('wrong-key, future and oversized reviews stay open in the alert and digest',async()=>{
  const {queueIssues,queueBreakdown}=await import('../report-health.mjs');
  const key='a'.repeat(64),status='mitigated';
  const review={key,status,reviewedAt:stamp,reason:'synthetic evidence only',expiresAt:new Date(now+60000).toISOString()};
  for(const change of [{key:'b'.repeat(64)},{status:'not-affected'},{reviewedAt:new Date(now+10).toISOString()},
    {expiresAt:new Date(now+31*86400000).toISOString()},{reviewedAt:null}]){
    const q={...queue,items:[{key,status,severity:'HIGH',decision:{...review,...change}}]};
    assert.match(reviewCounts(q,now)[1],/0 critical and 1 high/);
    assert(queueIssues(q,{date:stamp},now).some(s=>s.includes('0 critical / 1 high')));
    assert.equal(queueBreakdown(q,now).expiringWeek,0);
  }
});
