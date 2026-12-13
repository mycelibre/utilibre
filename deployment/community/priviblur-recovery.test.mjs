import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { collect, notifyReleaseIssues, observe, reportIssues } from './service-recovery.mjs';
import { completeTimeline, priviblurPlan, recoverPriviblur, withReleaseLock } from './priviblur-recovery.mjs';

const first = 1_800_000_000_000;
const period = 300_000;
const now = first + period;
const bad = { public: { timeline: 'http-502' }, origin: { robots: 'unreachable' } };
const good = { public: { timeline: 'ok' }, origin: { robots: 'ok' } };
const oom = { id: 'app', image: 'pinned', started: 'old', network: 'net', peers: ['cache', 'gateway'],
  health: 'unhealthy', streak: 3, kills: 1, oom: true, active: 0 };
const after = { ...oom, started: 'new', health: 'healthy', streak: 0, kills: 0, oom: false };

function incident() {
  const state = { incident: first, joint: observe(observe({}, { outage: 'confirmed' }, first), { outage: 'confirmed' }, now) };
  for (const zone of ['origin', 'public']) state[zone] = observe(observe({}, bad[zone], first), bad[zone], now);
  state.plan = priviblurPlan(state, oom, false, now);
  return state;
}
function report(state) {
  const healthy = { public: { failures: 0 }, origin: { failures: 0 } };
  return { checkedAt: now, services: { microstudio: healthy, 'utilibre-vector': healthy, priviblur: state } };
}
function transaction() {
  const calls = [];
  const state = incident();
  return { calls, state, deps: {
    sample: async () => calls.includes('restart:app') ? good : bad,
    runtime: async () => calls.includes('restart:app') ? after : oom,
    clock: () => now, held: async () => false, locked: fn => fn(), observe,
    save: async () => calls.push(state.lastResult), restart: async id => calls.push('restart:' + id),
  } };
}

test('timeline needs a complete document with a post and a working-form permalink', () => {
  const html = '<div class="post" data-post-id="123456"><a href="/blog/123456">Post</a></div></html>';
  assert.ok(completeTimeline(html));
  for (const bad of [html.slice(0, -7), html.replace('data-post-id', 'id'), html.replace('/blog/123456', '/')]) {
    assert.equal(completeTimeline(bad), false);
  }
});

test('both sustained failures and an idle, unhealthy, OOM-killed worker are required', () => {
  const state = incident();
  assert.equal(state.plan.action, 'restart-existing');
  for (const runtime of [null, { ...oom, active: 1 }, { ...oom, kills: 0 }, { ...oom, oom: false },
    { ...oom, streak: 2 }, { ...oom, health: 'healthy' }]) {
    assert.equal(priviblurPlan(state, runtime, false, now).action, 'none');
  }
  for (const change of [{ joint: { failures: 1 } }, { public: { ...state.public, failures: 1 } }, { origin: { ...state.origin, failures: 1 } },
    { public: { ...state.public, checks: good.public } }, { public: { ...state.public, checks: { timeline: 'probe-error' } } }, { origin: { ...state.origin, checks: good.origin } },
    { origin: { ...state.origin, checks: { robots: 'http-503' } } }, { lastAttemptAt: now - 3599999 },
    { attemptedIncident: first, lastAttemptAt: first - 3600001 }]) {
    assert.equal(priviblurPlan({ ...state, ...change }, oom, false, now).action, 'none');
  }
  assert.equal(priviblurPlan(state, oom, true, now).action, 'none');
});

test('startup, rapid polls and upstream-only failure cannot trigger a restart', async () => {
  const deps = { held: async () => false, request: () => async () => new Response('fixture', { status: 503 }),
    inspect: async () => null, priviblurRuntime: async () => oom, samplePriviblur: async () => bad };
  const initial = await collect({}, { ...deps, now: first });
  const immediate = await collect(initial, { ...deps, now: first + 1 });
  assert.equal(immediate.services.priviblur.plan.action, 'none');
  const confirmed = await collect(immediate, { ...deps, now });
  assert.equal(confirmed.services.priviblur.plan.action, 'restart-existing');
  const upstreamOnly = await collect(confirmed, { ...deps, now: now + period,
    samplePriviblur: async () => ({ public: bad.public, origin: good.origin }),
    priviblurRuntime: async () => assert.fail('upstream-only outage reached Docker'),
  });
  assert.equal(upstreamOnly.services.priviblur.plan.action, 'none');
  assert.ok(reportIssues(upstreamOnly, now + period).includes('Anonymous trending journey failed: priviblur'));
});

test('a replaced app, changed peers, recovered local route, hold, stale plan or failed journal blocks restart', async () => {
  for (const override of [{ runtime: async () => ({ ...oom, started: 'replacement' }) },
    { runtime: async () => ({ ...oom, peers: ['new-cache', 'gateway'] }) },
    { runtime: async () => ({ ...oom, active: 1 }) }, { held: async () => true },
    { clock: () => now + 46000 }, { sample: async () => good }]) {
    const { state, deps, calls } = transaction();
    assert.equal(await recoverPriviblur(state, { ...deps, ...override }), 'revalidation-failed');
    assert.deepEqual(calls, []);
  }
  const { state, deps, calls } = transaction();
  await assert.rejects(recoverPriviblur(state, { ...deps, save: async () => { throw Error('full'); } }), /full/);
  assert.deepEqual(calls, []);
});

test('shared flock excludes a second caller and releases after success or failure', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'priviblur-lock-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'release.lock');
  await writeFile(file, '');
  const { state, deps, calls } = transaction();
  await withReleaseLock(async () => {
    assert.equal(await recoverPriviblur(state, { ...deps, locked: fn => withReleaseLock(fn, file) }), 'release-lock-busy');
  }, file);
  assert.deepEqual(calls, []);
  assert.equal(state.attemptedIncident, undefined);
  await assert.rejects(withReleaseLock(async () => { throw Error('fixture'); }, file), /fixture/);
  assert.equal(await withReleaseLock(async () => 'released', file), 'released');
});

test('only the exact app restarts once and passing native plus public probes clear the outage', async () => {
  const { state, deps, calls } = transaction();
  assert.equal(await recoverPriviblur(state, deps), 'verified-recovered');
  assert.deepEqual(calls, ['attempt-started', 'restart:app', 'verified-recovered']);
  assert.deepEqual(reportIssues(report(state), now), []);
  assert.equal(await recoverPriviblur(state, deps), 'revalidation-failed');
  assert.equal(calls.length, 3);
});

test('an exhausted attempt reaches the normal availability notifier and relay refusal retains pending state', async () => {
  for (const failure of ['restart', 'identity', 'journey']) {
    const { state, deps, calls } = transaction();
    const failing = { ...deps };
    if (failure === 'restart') failing.restart = async () => { throw Error('fixture'); };
    if (failure === 'identity') failing.runtime = async () => calls.includes('restart:app') ? { ...after, peers: [] } : oom;
    if (failure === 'journey') failing.sample = async () => bad;
    assert.equal(await recoverPriviblur(state, failing), 'restart-verification-failed');
    assert.equal(priviblurPlan(state, oom, false, now + 7200000).reason, 'attempt-exhausted');
    const issues = reportIssues(report(state), now);
    assert.ok(issues.includes('Priviblur automatic recovery exhausted; operator review required'));
    let ack;
    assert.throws(() => notifyReleaseIssues(null, issues, { now, send: () => { throw Error('offline'); }, acknowledge: x => { ack = x; } }));
    assert.equal(ack, undefined);
    const messages = [];
    const mail = { now, send: (...args) => messages.push(args), acknowledge: x => { ack = x; } };
    notifyReleaseIssues(null, issues, mail);
    notifyReleaseIssues(ack, issues, mail);
    assert.equal(messages.length, 1);
    assert.match(messages[0][1], /automatic recovery exhausted/);
  }
});
