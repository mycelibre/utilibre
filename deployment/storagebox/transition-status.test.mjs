// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceIds } from './backup-native.mjs';
import { policy } from './completion.mjs';
import { classes } from './local-retention.mjs';
import { compareReadback } from './restore-selection.mjs';
import { transitionStatus } from './transition-status.mjs';

const now = Date.parse('2026-12-25T18:00:00Z');
const date = new Date(now - 3600000).toISOString();
function fixture() {
  const selectionHash = 'a'.repeat(64);
  return {
    selection: { snapshots: sourceIds.map(id => ({ id })), problems: [] },
    reviews: classes.map(({ id }) => ({ id, held: [], keep: 2, eligible: 0 })),
    upload: { policy, selectionHash, date, snapshot:'b'.repeat(64), sourceIds,
      scope:'native-app-snapshots', sourceCount:sourceIds.length, status:'uploaded-and-metadata-checked',
      retention:{ policy:'7 daily + 4 weekly, capped at 28 days', kept:4, metadataChecked:true } },
    attempt: { policy, selectionHash, date, status:'passed' },
    recovery: { policy, date, scope:'representative', status:'passed', results:
      ['freshrss-native-restore','storagebox-encrypted-roundtrip'].map(id => ({ id, status:'passed' })) },
  };
}

test('transition separates a new selectable generation, two replacements and historical holds', () => {
  const data = fixture();
  const id = 'identity';
  const review = data.reviews.find(r => r.id === id);
  Object.assign(review, { blocked:'private-detail', keep:0, held:[{ name:'private-file', reason:'private-exception' }] });
  data.selection.snapshots = data.selection.snapshots.filter(s => s.id !== id);
  data.selection.problems.push({ source:id, reason:'private-detail' });
  let report = transitionStatus(data, now);
  assert.deepEqual(report.unselectable, [id]);
  assert.deepEqual(report.blockedClasses, [id]);
  assert.deepEqual(report.holds, [{ id, held:1, reasons:{ other:1 } }]);
  assert.doesNotMatch(JSON.stringify(report), /private-|[0-9a-f]{64}/);
  data.selection = fixture().selection;
  review.keep = 1;
  report = transitionStatus(data, now);
  assert.deepEqual(report.unselectable, []);
  assert.deepEqual(report.blockedClasses, [id]);
  assert.equal(report.status, 'blocked');
  delete review.blocked;
  review.keep = 2;
  report = transitionStatus(data, now);
  assert.deepEqual(report.blockedClasses, []);
  assert.equal(report.status, 'blocked');
  review.held = [];
  assert.equal(transitionStatus(data, now).status, 'checks-passed');
});

test('missing evidence, a failed retry or an expired receipt keeps the transition blocked', () => {
  for (const change of [d => { delete d.attempt; }, d => { d.attempt.status='failed'; },
    d => { d.attempt.selectionHash='c'.repeat(64); }, d => { delete d.upload; },
    d => { d.recovery.policy='legacy'; }, d => { d.recovery.date=new Date(now+1).toISOString(); },
    d => { d.upload.date=d.attempt.date=new Date(now-36*3600000).toISOString(); }]) {
    const data = fixture();
    change(data);
    assert.equal(transitionStatus(data, now).status, 'blocked');
  }
});

test('a similarly sized but substituted inventory or missing class cannot pass', () => {
  for (const change of [d => { d.reviews.pop(); }, d => { d.reviews[0] = d.reviews[1]; },
    d => { d.selection.snapshots[0].id = 'unapproved'; }, d => { d.selection.snapshots.pop(); },
    d => { d.reviews[0].held = undefined; }, d => { d.selection.snapshots[0] = d.selection.snapshots[1]; }]) {
    const data = fixture();
    change(data);
    assert.throws(() => transitionStatus(data, now), /inventory/);
  }
});


test('closed edition binds each generation, destination, membership and permissions independently', () => {
  const expected = {snapshot:'edition',destination:'archive',attempt:'second',selectionHash:'plan',
    files:['feed','settings'].map((name,i)=>({name,source:name,generation:'day'+i,mode:0o600,bytes:5,hash:'a'.repeat(64)}))};
  const copy = {snapshot:'edition',destination:'archive',attempt:'second',selectionHash:'plan',
    latest:'passed',acknowledged:true,trusted:true,independent:true,previousAvailable:true,
    files:['settings','feed'].map((name,i)=>({name,source:name,generation:'day'+(1-i),mode:0o600,bytes:5,hash:'a'.repeat(64)}))};
  assert.equal(compareReadback(expected,copy),'pass');
  for(const delta of [{generation:'day0'},{mode:0o640},{name:'swap'},{bytes:0},{mode:null},{hash:'invalid'}])
    assert.equal(compareReadback(expected,{...copy,files:[{...copy.files[0],...delta},copy.files[1]]}),'fail');
  for(const delta of [{destination:'fallback'},{latest:'failed'},{trusted:false},{independent:false},
    {files:[...copy.files,copy.files[0]]},{attempt:'first'},{files:[]}])
    assert.equal(compareReadback(expected,{...copy,...delta}),'fail');
  for(const delta of [{files:null},{acknowledged:null},{previousAvailable:null}])
    assert.equal(compareReadback(expected,{...copy,...delta}),'unknown');
});

test('a good readback does not resolve a hold or a later failed attempt',()=>{
  const d=fixture();
  const edition={snapshot:d.upload.snapshot,selectionHash:d.upload.selectionHash,destination:'store',attempt:'one',
    files:sourceIds.map(source=>({source,name:'db',mode:0o600,bytes:2,hash:'d'.repeat(64),generation:'first',required:true}))};
  assert.equal(transitionStatus(d,now).readbackStatus,'unknown');
  d.readback={expected:edition,observed:{...structuredClone(edition),trusted:true,latest:'passed',
    independent:true,acknowledged:true,previousAvailable:true}};
  d.reviews[0].held=[{name:'older',reason:'unverified'}];
  d.attempt.status='failed';
  const r=transitionStatus(d,now);
  assert.equal(r.readbackStatus,'pass');
  assert.equal(r.uploadAndRecovery,true);
  assert.equal(r.matchingAttempt,false);
  assert.equal(r.holds.length,1);
  assert.equal(r.status,'blocked');
  assert.equal(compareReadback(edition,{...d.readback.observed,acknowledged:null}),'unknown');
  const partial=structuredClone(d);
  partial.readback.observed.files.pop();
  partial.readback.expected.files.pop();
  assert.equal(transitionStatus(partial,now).readbackStatus,'fail');
  for(const bytes of [0,null]){
    const empty={...edition,files:[{...edition.files[0],bytes}]};
    assert.equal(compareReadback(empty,{...d.readback.observed,...empty}),'fail');
  }
});

test('readback cannot waive a required native member or count a duplicated file twice',()=>{
  const base={snapshot:'s',destination:'store',attempt:'one',selectionHash:'plan',
    files:[{source:'identity',name:'identity.dump',generation:'first',mode:0o600,bytes:0,hash:'d'.repeat(64)}]};
  const seen={...structuredClone(base),trusted:true,latest:'passed',independent:true,acknowledged:true,previousAvailable:true};
  assert.equal(compareReadback(base,seen),'fail');
  for(const name of ['../other','./dump','a//dump','/dump']){
    const files=[{...base.files[0],name,bytes:1}];
    assert.equal(compareReadback({...base,files},{...seen,files}),'fail');
  }
  const sidecar={...base.files[0],source:'beaverhabits',name:'habits.db-wal'};
  const files=[sidecar,{...sidecar,name:'habits.db',bytes:3}];
  assert.equal(compareReadback({...base,files},{...seen,files}),'pass');
  assert.equal(compareReadback({...base,files},{...seen,files:[sidecar,sidecar]}),'fail');
});
