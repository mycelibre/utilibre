import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkService, collect, notifyReleaseIssues, observe, planRecovery, recover, releaseNotifications, reportIssues, requestFor, services } from './service-recovery.mjs';
import { journeyIssue, readJourney, recordJourney } from './editor-journey-result.mjs';

const down = { editor: 'unexpected-http-503' };
const up = { editor: 'ok' };
const fiveMinutes = 300_000;
const now = 1_800_000_000_000;
const id = '1'.repeat(64);
const gatewayId = '2'.repeat(64);
const image = 'sha256:' + '3'.repeat(64);
const labels = service => ({
  'com.docker.compose.project': 'utilibre-microstudio',
  'com.docker.compose.service': service,
  'com.docker.compose.oneoff': 'False',
});
const crash = {
  id, image, name: '/utilibre-microstudio-app-1', labels: labels('app'), networkMode: 'container:' + gatewayId,
  status: 'exited', exitCode: 1, oomKilled: false,
};
const gateway = {
  id: gatewayId, image, name: '/utilibre-microstudio-gateway-1', labels: labels('gateway'), status: 'running',
};
const confirmed = { failures: 3, firstFailedAt: now - 2 * fiveMinutes, checks: down };
const planInput = { service: 'microstudio', publicCheck: confirmed, origin: confirmed, app: crash, gateway, now };

test('only separated failed samples count and recovery preserves the outage bounds', () => {
  const good = observe({}, up, now - fiveMinutes);
  const a = observe(good, down, now);
  const rapid = observe(a, down, now + 100);
  assert.equal(rapid.failures, 1);
  const b = observe(rapid, down, now + fiveMinutes);
  const c = observe(b, down, now + 2 * fiveMinutes);
  assert.equal(c.failures, 3);
  assert.equal(observe(c, down, now + 20 * fiveMinutes).failures, 1);
  assert.deepEqual(observe(c, up, now + 3 * fiveMinutes).lastIncident, {
    firstFailedAt: now, lastHealthyAt: now - fiveMinutes, recoveredAt: now + 3 * fiveMinutes,
  });
});

test('plan starts only the matching exited application after confirmed origin and public failures', () => {
  assert.deepEqual(planRecovery(planInput), { action: 'start-existing', id, image });
  for (const change of [
    { publicCheck: { ...confirmed, failures: 2 } },
    { origin: { ...confirmed, failures: 0 } },
    { publicCheck: { ...confirmed, checks: up } },
    { origin: { ...confirmed, checks: up } },
    { gateway: { ...gateway, status: 'exited' } },
    { app: { ...crash, networkMode: 'container:old' } },
    { app: { ...crash, status: 'running' } },
    { app: { ...crash, status: 'restarting' } },
    { app: { ...crash, oomKilled: true } },
    { app: { ...crash, oomKilled: undefined } },
    { app: { ...crash, exitCode: 0 } },
    { app: { ...crash, exitCode: 137 } },
    { app: { ...crash, labels: labels('other') } },
    { lastAttemptAt: now - fiveMinutes },
    { attemptedIncident: confirmed.firstFailedAt },
    { held: true },
    { service: 'utilibre-vector' },
  ]) assert.equal(planRecovery({ ...planInput, ...change }).action, 'none', JSON.stringify(change));
});

function makeReport() {
  return {
    checkedAt: now,
    services: {
      microstudio: {
        public: { ...confirmed }, origin: { ...confirmed }, plan: planRecovery(planInput),
      },
    },
  };
}

test('recovery persists its sole attempt before start and checks both origins before declaring success', async () => {
  const report = makeReport();
  const calls = [];
  const deps = {
    inspect: async name => name.endsWith('app-1') ? crash : gateway,
    held: async () => false,
    save: async state => calls.push(state.services.microstudio.lastResult),
    start: async container => calls.push(container),
    verify: async () => { calls.push('verify'); return { public: { editor: 'ok' }, origin: { editor: 'ok' }, checkedAt: now + 1 }; },
    sample: async () => ({ public: down, origin: down }), clock: () => now,
  };
  assert.equal(await recover(report, deps), 'verified-recovered');
  assert.deepEqual(calls, ['attempt-started', id, 'verify', 'verified-recovered']);
  assert.equal(report.services.microstudio.public.failures, 0);
  assert.equal(report.services.microstudio.origin.lastIncident.recoveredAt, now + 1);
  assert.equal(await recover(report, { ...deps, clock: () => now + 1000 }), 'revalidation-failed');
  assert.equal(calls.length, 4);
  const failed = makeReport();
  assert.equal(await recover(failed, { ...deps, verify: async () => null }), 'verification-failed');
  assert.equal(failed.services.microstudio.attemptedIncident, confirmed.firstFailedAt);
});

test('a replaced container, a maintenance hold, a stale plan and a failed journal write block start', async () => {
  const report = makeReport();
  let starts = 0;
  const deps = {
    inspect: async name => name.endsWith('app-1') ? crash : gateway,
    held: async () => false, save: async () => undefined,
    start: async () => { starts++; }, verify: async () => true,
    sample: async () => ({ public: down, origin: down }), clock: () => now,
  };
  assert.equal(await recover(report, {
    ...deps, inspect: async name => name.endsWith('app-1') ? { ...crash, id: '4'.repeat(64) } : gateway,
  }), 'revalidation-failed');
  assert.equal(await recover(report, { ...deps, held: async () => true }), 'revalidation-failed');
  assert.equal(await recover(report, { ...deps, clock: () => now + 31_000 }), 'revalidation-failed');
  assert.equal(await recover(report, { ...deps, sample: async () => ({ public: up, origin: down }) }), 'revalidation-failed');
  await assert.rejects(recover(report, { ...deps, save: async () => { throw Error('disk full'); } }), /disk full/);
  assert.equal(starts, 0);
});

const response = (body, contentType, extra = {}) => new Response(body, {
  status: extra.status ?? 200,
  headers: { 'content-type': contentType, ...extra.headers },
});

test('MicroStudio checks editor identity, both bundles and sandbox redirect without following it', async () => {
  const result = await checkService(services[0], async (path, method, host) => {
    if (path === '/all.js') {
      assert.equal(method, 'HEAD');
      return response(null, 'text/javascript');
    }
    if (host) return response(null, 'text/plain', {
      status: 302, headers: { location: 'https://microstudio.utilibre.org/', 'content-security-policy': 'sandbox allow-scripts' },
    });
    return response('<a id="menu-projects">Projects</a>', 'text/html');
  });
  assert.deepEqual(result, { editor: 'ok', editorBundle: 'ok', preview: 'ok', previewBundle: 'ok' });
  const held = await checkService(services[0], async () => response('Release hold', 'text/html'));
  assert.equal(held.editor, 'unexpected-http-200');
  assert.equal(held.preview, 'unexpected-http-200');
});

test('Vector discovers the current release assets and detects an unavailable WASM binary', async () => {
  const paths = [];
  const result = await checkService(services[1], async (path, method) => {
    paths.push(path);
    if (path === '/') return response('<title>Utilibre Vector</title><script src="/assets/index-test.js"></script>', 'text/html');
    if (path.endsWith('.js')) return response('const wasm="/assets/graphite_wasm_wrapper_bg-new.wasm";', 'application/javascript');
    assert.equal(method, 'GET');
    return response(null, 'text/html', { status: 404 });
  });
  assert.deepEqual(paths, ['/', '/assets/index-test.js', '/assets/graphite_wasm_wrapper_bg-new.wasm']);
  assert.deepEqual(result, { editor: 'ok', editorBundle: 'ok', wasmBundle: 'unexpected-http-404' });
  const oversized = await checkService(services[1], async () => response('x'.repeat(1024 * 1024 + 1), 'text/html'));
  assert.equal(oversized.editor, 'request-failed');
});

test('origin requests preserve the desired Host header on loopback', async t => {
  const server = createServer((request, response) => {
    response.setHeader('content-type', 'text/plain');
    response.end(request.headers.host);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const request = requestFor({ ...services[0], port: server.address().port }, 'origin');
  assert.equal(await (await request('/', 'GET')).text(), 'microstudio.utilibre.org');
  assert.equal(await (await request('/', 'GET', 'microstudio-run.utilibre.org')).text(), 'microstudio-run.utilibre.org');
});

test('reports separate edge-only failures, stale telemetry and failed checks from action', async () => {
  const previous = {
    services: {
      microstudio: { public: { ...confirmed, checkedAt: now - fiveMinutes, countedAt: now - fiveMinutes } },
    },
  };
  const observations = await collect(previous, {
    now, held: async () => false, samplePriviblur: async () => ({ public: { timeline: 'ok' }, origin: { robots: 'ok' } }),
    request: (service, zone) => async () => zone === 'public' || service.id !== 'microstudio'
      ? response('Bad gateway', 'text/plain', { status: 502 })
      : response('<a id="menu-projects">Projects</a>', 'text/html'),
    inspect: async () => assert.fail('No Docker inspection for a single origin failure'),
  });
  assert.equal(observations.services.microstudio.plan.action, 'none');
  assert.deepEqual(reportIssues(observations, now), ['Release availability check failed: microstudio']);
  assert.deepEqual(reportIssues(observations, now + 4 * fiveMinutes), ['Release availability monitoring is unavailable or stale']);
  observations.services.microstudio.public.failures = 0;
  observations.services.microstudio.origin.failures = 2;
  assert.deepEqual(reportIssues(observations, now), ['Release origin check failed: microstudio']);
});

test('native failed or timed out journeys persist across samples, then clear or go stale', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'editor-journey-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const issueAt = async time => journeyIssue('graphite', await readJourney('graphite', dir), time);
  assert.match(await issueAt(now), /unavailable or stale/);
  await recordJourney('graphite', 'exit-code', dir, now);
  await recordJourney('graphite', 'timeout', dir, now + 1);
  assert.equal(await issueAt(now + 1), null);
  await recordJourney('graphite', 'timeout', dir, now + fiveMinutes);
  assert.equal(await issueAt(now + fiveMinutes), 'Anonymous browser journey failed: graphite');
  await recordJourney('graphite', 'success', dir, now + 2 * fiveMinutes);
  assert.equal(await issueAt(now + 2 * fiveMinutes), null);
  assert.equal((await readJourney('graphite', dir)).lastIncident.firstFailedAt, now);
  assert.match(await issueAt(now + 6 * fiveMinutes), /unavailable or stale/);
});

test('notification acknowledgement survives unrelated failures and retries a rejected delivery', () => {
  const issue = 'Anonymous browser journey failed: graphite';
  const calls = [];
  let state;
  const deps = { now, send: (...args) => calls.push(args), acknowledge: accepted => { state = accepted; } };
  assert.throws(() => notifyReleaseIssues(state, [issue], { ...deps, send: () => { throw Error('relay offline'); } }));
  assert.equal(state, undefined);
  notifyReleaseIssues(state, [issue], deps);
  assert.deepEqual(state, { notified: [issue], sentAt: now });
  notifyReleaseIssues(state, [issue], deps);
  assert.deepEqual(calls, [['Utilibre release availability', issue]]);
  notifyReleaseIssues(state, [], { ...deps, now: now + 3 * fiveMinutes });
  assert.match(calls[1][1], /Cleared: Anonymous browser journey failed/);
});

test('new release outages are notified while earlier release issues stay open', () => {
  const micro = 'Release availability check failed: microstudio';
  const vector = 'Release availability check failed: utilibre-vector';
  const stale = 'Release availability monitoring is unavailable or stale';
  const previous = { notified: [micro], sentAt: now };
  assert.equal(releaseNotifications(previous, [micro, vector], now + fiveMinutes).due, false);
  const next = releaseNotifications(previous, [micro, vector], now + 3 * fiveMinutes);
  assert.equal(next.due, true);
  assert.deepEqual(next.opened, [vector]);
  const missing = releaseNotifications(next, [stale], now + 6 * fiveMinutes);
  assert.deepEqual(missing.closed, []);
  const resumed = releaseNotifications(missing, [], now + 9 * fiveMinutes);
  assert.deepEqual(resumed.closed, [micro, vector, stale]);
});
