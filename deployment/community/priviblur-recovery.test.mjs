import assert from 'node:assert/strict';
import { readFile, readdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { browsingObservation, publishObservation, collect, notifyReleaseIssues, observe, reportIssues } from './service-recovery.mjs';
import { completeTimeline, priviblurPlan, probeResult, recoverPriviblur, withReleaseLock } from './priviblur-recovery.mjs';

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
  const healthy = checks => ({ public: observe({}, checks, now), origin: observe({}, checks, now) });
  const editor = { editor: 'ok', editorBundle: 'ok' };
  return { checkedAt: now, services: {
    microstudio: healthy({ ...editor, preview: 'ok', previewBundle: 'ok' }),
    'utilibre-vector': healthy({ ...editor, wasmBundle: 'ok' }), priviblur: state,
  } };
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

test('only a complete Priviblur error page can report a Tumblr refusal', () => {
  const heading = '<h1 class="heading">Non 200 status code. Tumblr returned 403 </h1>';
  const body = '<html><title>Error - Priviblur</title>' + heading + '<p>private-fixture</p></html>';
  assert.equal(probeResult(body + '\n500'), 'http-500-tumblr-403');
  assert.equal(probeResult(body.replace('403', '404') + '\n500'), 'http-500-tumblr-404');
  assert.equal(probeResult(body + '\n500', true), 'http-500');
  assert.equal(probeResult(body + '\n403'), 'http-403');
  assert.equal(probeResult(body + '\n200'), 'unexpected-content');
  const post = '<div data-post-id="123456"><a href="/blog/123456">Post</a></div>';
  const page = body.replace(heading, post + heading);
  assert.equal(probeResult(page + '\n200'), 'ok');
  for (const html of [page, heading, body.slice(0, -7), body.replace('403', '304'), body.replace('Priviblur', 'Other')])
    assert.equal(probeResult(html + '\n500'), 'http-500');
  for (const raw of ['500', body, body + '\n000', body + '\nprivate-fixture'])
    assert.equal(probeResult(raw), 'probe-error');
  assert.equal(probeResult('User-agent: *\nDisallow: /\n200', true), 'ok');
});

test('a reported Tumblr refusal breaks the local outage streak and stays out of restart evidence', async () => {
  const denied = { public: { timeline: 'http-500-tumblr-403' }, origin: bad.origin };
  const deps = { held: async () => false, request: () => async () => new Response('fixture', { status: 503 }),
    inspect: async () => null, priviblurRuntime: async () => assert.fail('denial reached Docker') };
  const sample = (previous, at, result) => collect(previous, { ...deps, now: at, samplePriviblur: async () => result });
  const one = await sample({}, first, bad);
  const two = await sample(one, now, denied);
  const state = two.services.priviblur;
  assert.equal(state.public.failures, 2);
  assert.equal(state.origin.failures, 2);
  assert.equal(state.joint.failures, 0);
  assert.equal(state.plan.action, 'none');
  assert.ok(reportIssues(two, now).includes('Anonymous trending journey failed: priviblur'));
  const three = await sample(two, now + period, bad);
  assert.equal(three.services.priviblur.joint.failures, 1);
  const { state: planned, deps: recheck, calls } = transaction();
  assert.equal(await recoverPriviblur(planned, { ...recheck, sample: async () => denied }), 'revalidation-failed');
  assert.deepEqual(calls, []);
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

test('Priviblur and editor probes cannot borrow a fresh timestamp from a new report', () => {
  const incomplete = report(incident());
  delete incomplete.services.microstudio;
  const issues = reportIssues(incomplete, now);
  assert.match(issues.join(), /unavailable or stale/);
  assert.ok(issues.includes('Anonymous trending journey failed: priviblur'));
  for (const id of ['priviblur', 'microstudio', 'utilibre-vector']) {
    for (const zone of ['origin', 'public']) {
      const current = report({ public: observe({}, good.public, now), origin: observe({}, good.origin, now) });
      const row = current.services[id][zone];
      const check = () => reportIssues(current, now);
      row.checkedAt = now - 3 * period;
      assert.deepEqual(check(), []);
      for (const stamp of [undefined, now - 3 * period - 1, now + 60_001]) {
        row.checkedAt = stamp;
        assert.match(check().join(), /unavailable or stale/);
      }
      row.checkedAt = now;
      row.failures = -1;
      assert.match(check().join(), /unavailable or stale/);
      row.failures = 0;
      row.checks = { ...row.checks, other: 'ok' };
      delete row.checks[Object.keys(row.checks)[0]];
      assert.match(check().join(), /unavailable or stale/);
    }
  }
});

test('Priviblur rejects unrelated post links and missing evidence for a restart', () => {
  const unrelated = '<div data-post-id="123456"><a href="/blog/987654">Other</a></div></html>';
  assert.equal(completeTimeline(unrelated), false);
  const state = incident();
  for (const patch of [{ streak: undefined }, { streak: '4' }, { kills: Infinity }, { network: '' }])
    assert.equal(priviblurPlan(state, { ...oom, ...patch }, false, now).action, 'none');
  for (const patch of [{ incident: null }, { joint: {} }, { origin: { ...state.origin, failures: undefined } },
    { public: { ...state.public, checks: {} } }, { lastAttemptAt: 'missing' }])
    assert.equal(priviblurPlan({ ...state, ...patch }, oom, false, now).action, 'none');
  assert.equal(priviblurPlan(state, oom, undefined, now).action, 'none');
});

test('Priviblur rechecks maintenance, identity and new traffic after saving, before a restart', async () => {
  for (const reason of ['held', 'busy', 'expired', 'changed', 'undated']) {
    const { state, deps, calls } = transaction();
    if (reason === 'undated') delete state.origin.checkedAt;
    const saved = () => calls.includes('attempt-started');
    const changed = { ...deps, held: async () => saved() && reason === 'held',
      clock: () => saved() && reason === 'expired' ? now + 46_000 : now,
      runtime: async () => saved() && reason === 'busy' ? { ...oom, active: 1 } :
        saved() && reason === 'changed' ? { ...oom, image: 'substituted' } : oom };
    assert.equal(await recoverPriviblur(state, changed), 'revalidation-failed', reason);
    assert.equal(calls.some(s => s.startsWith('restart:')), false, reason);
  }
});

test('Priviblur refuses a green recovery when the worker still reports failure', async () => {
  for (const patch of [{ health: 'unhealthy' }, { oom: true }, { streak: 3 }]) {
    const { state, deps, calls } = transaction();
    const runtime = async () => calls.includes('restart:app') ? { ...after, ...patch } : oom;
    assert.equal(await recoverPriviblur(state, { ...deps, runtime }), 'restart-verification-failed');
    assert.equal(state.incident, first);
  }
});

test('Priviblur publishes only the current time and browsing verdict into the separate read-only view', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'public-probe-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const current = report(incident());
  const sample = current.services.priviblur.public;
  sample.privateField = 'synthetic';
  const view = join(dir,'public');
  for (const [timeline,status] of [['http-500','degraded'], ['http-500-tumblr-403','degraded'],
    ['probe-error','unknown'], ['ok','operational']]) {
    sample.checks = { timeline };
    await publishObservation(view, current);
    assert.deepEqual(await readdir(view), ['browsing.json']);
    assert.deepEqual(JSON.parse(await readFile(join(view,'browsing.json'),'utf8')), {
      status, checkedAt: new Date(sample.checkedAt).toISOString(),
    });
  }
});

test('upstream failures and direct refusals stay degraded without qualifying as local OOM evidence', async () => {
  const page = code => '<html><title>Error - Priviblur</title><h1>Non 200 status code. Tumblr returned ' + code + ' </h1></html>\n500';
  for (const [response, expected] of [['denied\n403', 'http-403'], ['wait\n429', 'http-429'],
    [page(429), 'http-500-tumblr-429'], [page(503), 'http-500-tumblr-503'], [page(403), 'http-500-tumblr-403']]) {
    const timeline = probeResult(response);
    assert.equal(timeline, expected);
    const denied = { public: { timeline }, origin: bad.origin };
    const { state, deps, calls } = transaction();
    assert.equal(await recoverPriviblur(state, { ...deps, sample: async () => denied }), 'revalidation-failed');
    assert.deepEqual(calls, []);
    const sample = (previous, at) => collect(previous, {
      now: at, held: async () => false, request: () => async () => new Response('fixture', { status: 503 }),
      inspect: async () => null, priviblurRuntime: async () => assert.fail('denial reached Docker'),
      samplePriviblur: async () => denied,
    });
    const two = await sample(await sample({}, first), now);
    assert.equal(two.services.priviblur.public.failures, 2);
    assert.equal(two.services.priviblur.joint.failures, 0);
    assert.equal(two.services.priviblur.plan.action, 'none');
    assert.deepEqual(browsingObservation(two), { status: 'degraded', checkedAt: new Date(now).toISOString() });
  }
  for (const code of ['200', '503 additional details', '5000'])
    assert.equal(probeResult(page(code)), 'http-500');
});

test('Priviblur rejects crossed permalinks and non-link attributes on timeline cards', () => {
  const card = (id, href) => '<div class="post" data-post-id="' + id + '"><header><a href="/blog/' + href + '/title">Post</a></header></div>';
  assert.equal(completeTimeline(card('123456','654321') + card('654321','123456') + '</html>'), false);
  assert.equal(completeTimeline(card('123456','123456').replace('href=', 'data-href=') + '</html>'), false);
  assert.equal(completeTimeline(card('123456','654321') + card('654321','654321') + '</html>'), true);
});
