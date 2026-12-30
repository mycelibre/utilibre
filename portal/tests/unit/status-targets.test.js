import { describe, expect, it, vi } from 'vitest';
import process from 'node:process';
import { parseStatusServices, mumbleStatusFromKuma, checkStatusTargets, probeDeadline, redlibBrowsingStatus, priviblurBrowsingStatus } from '../../server/status-targets.mjs';

it('gives a late successful lookup time for headers without retrying or extending a stalled lookup', () => {
  vi.useFakeTimers();
  try {
    for (const [lookup, error, limit] of [[0, null, 1050], [20, null, 1050], [1010, true, 1050],
      [1010, null, 1210], [1049, null, 1249]]) {
      const deadline = probeDeadline(new globalThis.AbortController().signal);
      if (lookup) {
        vi.advanceTimersByTime(lookup);
        deadline.lookup(error);
      }
      vi.advanceTimersByTime(limit - lookup - 1);
      expect(deadline.signal.aborted).toBe(false);
      vi.advanceTimersByTime(1);
      deadline.lookup(null);
      expect(deadline.signal.aborted).toBe(true);
      deadline.clear();
    }
    const batch = new globalThis.AbortController();
    const deadline = probeDeadline(batch.signal);
    vi.advanceTimersByTime(1020);
    deadline.lookup(null);
    batch.abort();
    expect(deadline.signal.aborted).toBe(true);
    deadline.clear();
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});

it('uses only a fresh, recognized Redlib browsing result', () => {
  const now = Date.parse('2026-12-02T03:45:00Z');
  const recent = { checkedAt: '2026-12-02T03:40:00Z', status: 'unavailable' };
  expect(redlibBrowsingStatus(recent, now)).toBe('unavailable');
  expect(redlibBrowsingStatus({ ...recent, status: 'operational' }, now)).toBe('operational');
  for (const receipt of [null, { ...recent, status: 'failed' }, { ...recent, checkedAt: 'invalid' },
    { ...recent, checkedAt: '2026-12-02T04:00:00Z' }, { ...recent, checkedAt: '2026-11-30T03:40:00Z' }]) {
    expect(redlibBrowsingStatus(receipt, now)).toBe('unknown');
  }
});

describe('status probe concurrency', () => {
  it('limits active service checks while preserving order and failure results', async () => {
    const targets = Array.from({ length: 14 }, (_, id) => ({ id }));
    const active = new Map();
    const started = [];
    let peak = 0;
    const pending = checkStatusTargets(targets, ({ id }) => new Promise(resolve => {
      started.push(id);
      active.set(id, () => {
        active.delete(id);
        resolve({ id, status: id === 3 ? 'unavailable' : 'operational' });
      });
      peak = Math.max(peak, active.size);
    }));
    expect(started).toEqual([0, 1, 2, 3, 4, 5]);
    // Complete in reverse order to exercise replenishment and result ordering.
    while (active.size) {
      const id = [...active.keys()].at(-1);
      active.get(id)();
      await Promise.resolve();
    }
    const results = await pending;
    expect(peak).toBe(6);
    expect(started).toEqual(targets.map(({ id }) => id));
    expect(results.map(({ id }) => id)).toEqual(started);
    expect(results[3]).toEqual({ id: 3, status: 'unavailable' });
  });

  it('keeps unstarted and interrupted checks unknown when a batch expires', async () => {
    vi.useFakeTimers();
    try {
      const targets = Array.from({ length: 8 }, (_, id) => ({ id }));
      const started = [];
      const pending = checkStatusTargets(targets, async ({ id }, signal) => {
        started.push(id);
        if (id === 0) return { id, status: 'degraded' };
        await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
        return { id, status: 'operational' };
      });
      await vi.advanceTimersByTimeAsync(22000);
      expect(started).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(await pending).toEqual(targets.map(({ id }) => ({ id, status: id === 0 ? 'degraded' : 'unknown' })));
    } finally { vi.useRealTimers(); }
  });

  it('returns an empty result when no service is configured', async () => {
    expect(await checkStatusTargets([], () => { throw Error('unexpected probe'); })).toEqual([]);
  });
});

describe('bounded status targets', () => {
  it('restricts LiveCodes probes to the public editor health endpoint', () => {
    const root = 'https://html.utilibre.org';
    expect(parseStatusServices(`livecodes=${root}/healthz`, '10.10.1.43')).toMatchObject([{ id: 'livecodes', require2xx: true }]);
    for (const target of [`${root}/`, `${root}/healthz?check=preview`, 'https://html-preview.utilibre.org/v9/']) {
      expect(parseStatusServices(`livecodes=${target}`, '10.10.1.43')).toEqual([]);
    }
  });
  it('restricts Wallabag probes to its public sign-in page', () => {
    expect(parseStatusServices('wallabag=https://wallabag.utilibre.org/login', '10.10.1.43')).toMatchObject([{ id: 'wallabag', require2xx: true }]);
    for (const suffix of ['/', '/view/1', '/login?url=http://internal/', '/login#fragment']) {
      expect(parseStatusServices(`wallabag=https://wallabag.utilibre.org${suffix}`, '10.10.1.43')).toEqual([]);
    }
  });
  it('rejects retired account probes even if legacy configuration still lists them', () => {
    const retired = ['projects=https://projects.utilibre.org/', 'trip=https://trip.utilibre.org/',
      'reactive-resume=http://192.0.2.7:3130/', 'penpot=http://192.0.2.7:3131/',
      'candlr=https://candlr.utilibre.org/login', 'opengist=http://192.0.2.7:3191/healthcheck',
      'bytestash=http://192.0.2.7:3204/api/auth/config', 'linkding=http://192.0.2.7:3194/health',
      'donetick=https://chores.utilibre.org/', 'grist=https://grist.utilibre.org/healthz',
      'wakapi=http://192.0.2.7:3136/', 'kitchenowl=http://192.0.2.7:3202/'];
    for (const spec of retired) expect(parseStatusServices(spec, '192.0.2.7')).toEqual([]);
  });
  it('checks native entry pages without admitting arbitrary probe paths', () => {
    for (const [id, host] of [['family-chess', 'chess'], ['beaverhabits', 'habits'], ['addy', 'aliases']]) {
      const root = `https://${host}.utilibre.org/${['beaverhabits', 'addy'].includes(id) ? 'login' : ''}`;
      expect(parseStatusServices(`${id}=${root}`, '10.10.1.43')).toMatchObject([{ id, require2xx: true }]);
      expect(parseStatusServices(`${id}=${root}private`, '10.10.1.43')).toEqual([]);
      expect(parseStatusServices(`${id}=https://evil.example/`, '10.10.1.43')).toEqual([]);
    }
  });
  it('uses Beaver’s login page instead of treating its normal root redirect as failure', () => {
    expect(parseStatusServices('beaverhabits=https://habits.utilibre.org/login', '10.10.1.43')).toMatchObject([{ id: 'beaverhabits', require2xx: true }]);
    for (const suffix of ['/', '/login?next=http://internal/', '/login/private', '/login#fragment']) {
      expect(parseStatusServices(`beaverhabits=https://habits.utilibre.org${suffix}`, '10.10.1.43')).toEqual([]);
    }
  });

  it('restricts Addy readiness to its exact login page without following redirects', () => {
    expect(parseStatusServices('addy=https://aliases.utilibre.org/login', '10.10.1.43')).toMatchObject([{ id: 'addy', require2xx: true }]);
    for (const target of ['https://aliases.utilibre.org/', 'https://aliases.utilibre.org/login?next=http://internal/', 'https://aliases.utilibre.org/login#fragment', 'https://user:pass@aliases.utilibre.org/login', 'http://aliases.utilibre.org/login']) {
      expect(parseStatusServices(`addy=${target}`, '10.10.1.43')).toEqual([]);
    }
  });

  it('checks each new static app only at its configured public entry page', () => {
    for (const id of ['kokoro-web', 'knit', 'newton', 'rustpad', 'autoredact', 'gravity', 'one-file-core', 'tiddlywiki', 'moocup']) {
      const root = `https://tools.utilibre.org/apps/${id}/`;
      expect(parseStatusServices(`${id}=${root}`, '10.10.1.43')).toMatchObject([{ id, require2xx: true }]);
      for (const target of [`${root}?url=http://internal/`, `${root}private`, 'https://evil.example/']) {
        expect(parseStatusServices(`${id}=${target}`, '10.10.1.43')).toEqual([]);
      }
    }
  });
  it('admits only the exact creative-tool roots', () => {
    const pairs = [['excalidraw', 'whiteboard'], ['svgedit', 'svg'], ['cyberchef', 'cyberchef'], ['image-scrubber', 'scrub']];
    for (const [id, host] of pairs) {
      expect(parseStatusServices(`${id}=https://${host}.utilibre.org/`, '10.10.1.43')).toHaveLength(1);
      expect(parseStatusServices(`${id}=https://${host}.utilibre.org/private`, '10.10.1.43')).toEqual([]);
    }
  });
  it('retains private HTTP checks and admits only the four exact HTTPS roots', () => {
    const entries = parseStatusServices('searxng=http://searxng:8080/healthz,redlib=http://10.10.1.43:3002/settings,zip-manager=https://zip.utilibre.org/,rawgraphs=https://charts.utilibre.org/,audiomass=https://audio.utilibre.org/,minipaint=https://paint.utilibre.org/', '10.10.1.43');
    expect(entries.map(({ id }) => id)).toEqual(['searxng', 'redlib', 'zip-manager', 'rawgraphs', 'audiomass', 'minipaint']);
    expect(entries.map(({ require2xx }) => require2xx)).toEqual([false, false, true, true, true, true]);
  });
  it('rejects public substitutions, credentials, paths, parameters and fragments', () => {
    const invalid = [
      'rawgraphs=https://evil.example/', 'searxng=https://charts.utilibre.org/',
      'rawgraphs=https://charts.utilibre.org.evil.example/',
      'rawgraphs=https://charts.utilibre.org/private', 'rawgraphs=https://charts.utilibre.org/?q=private',
      'rawgraphs=https://charts.utilibre.org/#private', 'rawgraphs=http://charts.utilibre.org/',
      'rawgraphs=https://user:pass@charts.utilibre.org/', 'rawgraphs=https://charts.utilibre.org:8443/',
      'redlib=http://user:pass@10.10.1.43:3002/', 'redlib=http://1.1.1.1/',
    ];
    expect(parseStatusServices(invalid.join(','), '10.10.1.43')).toEqual([]);
  });
  it('admits the four missing public roots only with their matching IDs and exact URLs', () => {
    for (const [id, host] of [['wbo', 'collab'], ['mapshaper', 'maps'], ['numbat', 'calc'], ['super-productivity', 'plan']]) {
      expect(parseStatusServices(`${id}=https://${host}.utilibre.org/`, '10.10.1.43')).toMatchObject([{ id, require2xx: true }]);
      for (const suffix of ['/other', '/?url=http://internal/', '/#fragment', ':8443/']) {
        expect(parseStatusServices(`${id}=https://${host}.utilibre.org${suffix}`, '10.10.1.43')).toEqual([]);
      }
      expect(parseStatusServices(`${id}=https://evil.example/`, '10.10.1.43')).toEqual([]);
    }
  });
  it('restricts Mumble to the configured native monitor API rather than a fake HTTP voice check', () => {
    expect(parseStatusServices('mumble=http://10.10.1.43:3125/api/status-page/heartbeat/utilibre', '10.10.1.43')).toHaveLength(1);
    for (const target of ['http://10.10.1.43:64738/', 'http://other:3125/api/status-page/heartbeat/utilibre', 'https://status.utilibre.org/api/status-page/heartbeat/utilibre', 'http://10.10.1.43:3125/api/status-page/heartbeat/utilibre?url=http://internal/']) {
      expect(parseStatusServices(`mumble=${target}`, '10.10.1.43')).toEqual([]);
    }
  });
});

describe('native Mumble monitor observation', () => {
  const now = Date.parse('2026-10-08T23:55:00.000Z');
  const page = { publicGroupList: [{ monitorList: [{ id: 38, name: 'Mumble · private TCP listener', type: 'port' }] }] };
  const heartbeat = (status = 1, time = '2026-10-08 23:50:00.000') => ({ heartbeatList: { 38: [{ status, time }] } });
  it('uses UTC despite the portal timezone and preserves the native observation time', () => {
    const prior = process.env.TZ;
    try {
      process.env.TZ = 'America/Guatemala';
      expect(mumbleStatusFromKuma(page, heartbeat(), now)).toEqual({ status: 'operational', check: 'tcp-listener', checkedAt: '2026-10-08T23:50:00.000Z' });
    } finally { if (prior === undefined) delete process.env.TZ; else process.env.TZ = prior; }
  });
  it('requires a valid reference clock before reporting listener health', () => {
    for (const clock of [NaN, Infinity, 'invalid', null]) {
      expect(mumbleStatusFromKuma(page, heartbeat(), clock)).toEqual({ status: 'unknown', check: 'tcp-listener' });
    }
  });
  it('preserves failed, pending and maintenance observations', () => {
    for (const [status, expected] of [[0, 'unavailable'], [2, 'degraded'], [3, 'maintenance']]) {
      expect(mumbleStatusFromKuma(page, heartbeat(status), now).status).toBe(expected);
    }
  });
  it('never substitutes snapshot time for stale, future, malformed or absent heartbeat evidence', () => {
    for (const health of [undefined, {}, { heartbeatList: { 38: [] } }, heartbeat(1, '2026-10-08 23:44:59.999'), heartbeat(1, '2026-10-08 23:55:00.001'), heartbeat(1, '2026-02-30 23:50:00.000'), heartbeat(1, 'invalid'), heartbeat('1'), heartbeat(9)]) {
      expect(mumbleStatusFromKuma(page, health, now)).toEqual({ status: 'unknown', check: 'tcp-listener' });
    }
  });
  it('requires exactly one matching native TCP monitor and its own heartbeat', () => {
    const monitor = page.publicGroupList[0].monitorList[0];
    for (const metadata of [undefined, {}, { publicGroupList: [] }, ...[
      [{ ...monitor, name: 'Mumble' }], [{ ...monitor, type: 'http' }],
      [{ ...monitor, id: 39 }], [{ ...monitor, id: '38' }], [monitor, { ...monitor, id: 39 }],
    ].map(monitorList => ({ publicGroupList: [{ monitorList }] }))]) {
      expect(mumbleStatusFromKuma(metadata, heartbeat(), now)).toEqual({ status: 'unknown', check: 'tcp-listener' });
    }
  });
});

it('requires a current Priviblur timeline result even if the homepage responds', () => {
  const now = Date.parse('2026-03-01T14:00:00Z');
  const at = age => new Date(now - age).toISOString();
  for (const status of ['operational', 'degraded']) {
    expect(priviblurBrowsingStatus({ status, checkedAt: at(900000) }, now)).toBe(status);
    for (const checkedAt of [undefined, 'invalid', at(900001), at(-1)]) {
      expect(priviblurBrowsingStatus({ status, checkedAt }, now)).toBe('unknown');
    }
  }
  expect(priviblurBrowsingStatus({ status: 'other', checkedAt: at(0) }, now)).toBe('unknown');
});
