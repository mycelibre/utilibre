import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { containerMetrics, evaluate, inventoryRows, probeMetrics, retainHistory } from './performance-monitor.mjs';

test('inventory retries a deployment race with a fresh list, not partial output', () => {
  let calls = 0;
  const old = 'a'.repeat(64), next = 'b'.repeat(64);
  const result = inventoryRows((_binary, args, options) => {
    assert.deepEqual(options.stdio, ['ignore', 'pipe', 'pipe']);
    calls++;
    if (calls === 1) return old;
    if (calls === 2) throw Object.assign(Error('private process output'), {
      status: 1, stderr: 'Error response from daemon: No such container: ' + old, stdout: '{"id":"partial"}',
    });
    if (calls === 3) return next;
    assert.equal(args.at(-1), next);
    return JSON.stringify({id: next, running: true, name: 'replacement'});
  });
  assert.equal(calls, 4);
  assert.deepEqual(result, [{id: next, name: 'replacement'}]);
});
test('inventory errors are bounded and do not expose child-process output', () => {
  const id = 'a'.repeat(64);
  for (const [stderr, expectedCalls] of [['permission denied: PRIVATE', 2], ['error: no such object: ' + id, 5]]) {
    let calls = 0;
    assert.throws(() => inventoryRows((_binary, args) => {
      calls++;
      if (args[0] === 'ps') return id;
      throw Object.assign(Error('PRIVATE'), {status: 1, stderr, stdout: 'PRIVATE'});
    }), error => error.message === (expectedCalls === 5 ? 'Cannot verify removed container IDs' : 'Cannot inspect running containers') && !JSON.stringify(error).includes('PRIVATE'));
    assert.equal(calls, expectedCalls);
  }
});
test('consecutive Docker listing races use exact containerd task IDs', () => {
  const missing = 'a'.repeat(64), live = 'b'.repeat(64);
  const rows = inventoryRows((bin, args) => {
    if (args[0] === 'ps') { assert(args.includes('--no-trunc')); return [missing, live].join('\n'); }
    if (bin === 'ctr') return live;
    throw Object.assign(Error(), {status: 1, stderr: 'Error response from daemon: No such container: ' + missing,
      stdout: JSON.stringify({id: live, running: true})});
  });
  assert.deepEqual(rows, [{id: live}]);
});
test('a timed-out list can use the local Docker index and exact live states', () => {
  const ids = ['a'.repeat(64), 'b'.repeat(64)];
  const run = (_binary, args) => {
    if (args[0] === 'ps') throw Object.assign(Error('PRIVATE'), {code: 'ETIMEDOUT'});
    if (args[0] === 'info') return '/var/lib/docker';
    assert.deepEqual(args.slice(-2), ids);
    return ids.map((id, i) => JSON.stringify({id, running: i === 1})).join('\n');
  };
  assert.deepEqual(inventoryRows(run, dir => {
    assert.equal(dir, '/var/lib/docker/containers');
    return [...ids, 'metadata'];
  }), [{id: ids[1]}]);
  assert.throws(() => inventoryRows(run, () => { throw Error('PRIVATE'); }), {message: 'Cannot list running containers'});
  for (const bad of [{id: 'c'.repeat(64), running: true}, {id: ids[0]}]) {
    assert.throws(() => inventoryRows((bin, args) => args[0] === 'inspect' ? JSON.stringify(bad) : run(bin, args),
      () => [ids[0]]), {message: 'Invalid container inventory'});
  }
});
test('a stale Docker directory is excluded only after all missing IDs are verified', () => {
  const live = 'a'.repeat(64), stale = 'b'.repeat(64);
  for (const task of [live, stale, 'invalid']) {
    const run = (binary, args) => {
      if (args[0] === 'ps') throw Object.assign(Error(), {code: 'ETIMEDOUT'});
      if (args[0] === 'info') return '/var/lib/docker';
      if (binary === 'ctr') return task;
      throw Object.assign(Error(), {status: 1, stderr: 'Error response from daemon: No such container: ' + stale,
        stdout: JSON.stringify({id: live, running: true})});
    };
    if (task === live) assert.deepEqual(inventoryRows(run, () => [live, stale]), [{id: live}]);
    else assert.throws(() => inventoryRows(run, () => [live, stale]), {message: 'Cannot verify removed container IDs'});
  }
});
test('inventory rejects empty, malformed and incomplete results', () => {
  assert.throws(() => inventoryRows(() => ''), /No running containers/);
  for (const output of ['not json', '{"id":"one"}\n']) {
    assert.throws(() => inventoryRows((_binary, args) => args[0] === 'ps' ? 'aaaaaaaaaaaa\nbbbbbbbbbbbb\n' : output), /Invalid container inventory/);
  }
});

const baseline = { name: 'test', id: 'id', startedAt: 'start', usage: 1000000, quota: 2,
  periods: 100, throttled: 10, throttledUsec: 100000, memoryMiB: 100, workingMiB: 80,
  limitMiB: 200, oomKills: 0, restarts: 0, pids: 2, health: 'healthy' };
test('CPU is normalized to quota; throttling uses eligible periods, not wall time', () => {
  const c = containerMetrics({ ...baseline, usage: 91000000, periods: 700, throttled: 310, throttledUsec: 20100000 }, baseline, 60);
  assert.equal(c.cores, 1.5); assert.equal(c.quotaPercent, 75);
  assert.equal(c.throttledPercent, 50); assert.equal(c.throttledSeconds, 20); assert.equal(c.memoryPercent, 40);
});
test('restarts, recreation and counter resets cannot become negative or inflated usage', () => {
  for (const changes of [{ id: 'other' }, { startedAt: 'new' }, { usage: 1 }]) {
    assert.equal(containerMetrics({ ...baseline, ...changes }, baseline, 60).cores, null);
  }
  const restarted = containerMetrics({ ...baseline, startedAt: 'new', restarts: 1 }, baseline, 60);
  assert.equal(restarted.restartDelta, 1); assert.equal(restarted.oomDelta, null);
  assert.equal(containerMetrics(baseline, undefined, 60).cores, null);
  assert.equal(containerMetrics({ ...baseline, quota: null }, baseline, 60).quotaPercent, null);
});
const metrics = (cpu = 90) => ({ containers: [{ name: 'test', quotaPercent: cpu, memoryPercent: 10 }],
  probes: [], host: { cpuPercent: 10, availableMiB: 5000, totalMiB: 10000, diskFreeGiB: 70 } });
test('disk headroom warns before a large release can fill the root filesystem', () => {
  const sample = metrics(10);
  sample.host.diskFreeGiB = 60;
  assert.equal(evaluate(sample).issues.length, 0);
  sample.host.diskFreeGiB = 59.9;
  assert.deepEqual(evaluate(sample).issues, ['Host: application disk has less than 60 GiB free']);
});
test('CPU recommendation needs sustained readings and resets after a gap or recovery', () => {
  let state = evaluate(metrics()); assert.equal(state.issues.length, 0);
  state = evaluate(metrics(), state); assert.equal(state.issues.length, 0);
  state = evaluate(metrics(), state); assert.equal(state.issues.length, 1);
  assert.equal(evaluate(metrics(), state, false).issues.length, 0);
  assert.equal(evaluate(metrics(20), state).issues.length, 0);
});
test('slow probes must be distinct; no repeated counting of the same heartbeat', () => {
  const sample = metrics(10); sample.probes = [{ id: 1, name: 'probe', at: 1, status: 1, stale: false, ms: 1500 }];
  let state = { ...evaluate(sample), probes: structuredClone(sample.probes) };
  for (let i = 0; i < 10; i++) state = { ...evaluate(sample, state), probes: structuredClone(sample.probes) };
  assert.equal(state.issues.length, 0);
  sample.probes[0].at = 2; state = { ...evaluate(sample, state), probes: structuredClone(sample.probes) };
  sample.probes[0].at = 3; assert.match(evaluate(sample, state).issues[0], /three distinct probes/);
});
test('probe collection excludes URLs, response messages and other fields', () => {
  const page = { publicGroupList: [{ monitorList: [{ id: 1, name: 'probe', url: 'secret' }] }] };
  const result = probeMetrics(page, { heartbeatList: { 1: [{ time: '2026-10-08 12:00:00', status: 1, ping: 20, msg: 'private' }] } }, Date.parse('2026-10-08T12:01:00Z'));
  assert.equal(result[0].stale, false); assert.equal(result[0].ms, 20);
  assert.doesNotMatch(JSON.stringify(result), /private|secret/);
  assert.equal(probeMetrics(page, {}, Date.now())[0].stale, true);
});
test('retention removes only expired date-named history; keeps seven calendar days', () => {
  const dir = mkdtempSync(join(tmpdir(), 'utilibre-performance-'));
  try {
    for (const name of ['2026-10-01.jsonl', '2026-10-02.jsonl', '2026-10-08.jsonl', 'state.json', 'notes']) writeFileSync(join(dir, name), '');
    retainHistory(dir, Date.parse('2026-10-08T12:00:00Z'));
    assert.deepEqual(readdirSync(dir).sort(), ['2026-10-02.jsonl', '2026-10-08.jsonl', 'notes', 'state.json']);
  } finally { rmSync(dir, { recursive: true }); }
});
