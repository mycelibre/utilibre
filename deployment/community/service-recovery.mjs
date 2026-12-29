import { execFile } from 'node:child_process';
import { chmod, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { Readable } from 'node:stream';
import { checkService, publicRequestFor, services as editors } from './release-probes.mjs';
export { checkService } from './release-probes.mjs';
import { possibleLocalOutage, priviblurPlan, readPriviblurRuntime, recoverPriviblur,
  samplePriviblur, tumblrRefusal } from './priviblur-recovery.mjs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const docker = promisify(execFile);
const interval = 5 * 60_000;
const maxGap = 2 * interval;
const minGap = 4 * 60_000;
const cooldown = 60 * 60_000;
const stateDirectory = '/var/lib/utilibre-service-recovery';
const maintenanceHold = '/run/utilibre-service-recovery.hold';
const appName = 'utilibre-microstudio-app-1';
const gatewayName = 'utilibre-microstudio-gateway-1';

const originPorts = { microstudio: 3251, 'utilibre-vector': 3234 };
export const services = editors.map(service => ({ ...service, port: originPorts[service.id] }));

export function requestFor(service, zone) {
  if (zone === 'public') return publicRequestFor(service);
  return (path, method, host = service.host, headers) => {
    const signal = AbortSignal.timeout(6000);
    // Send an explicit virtual host to the loopback origin, without DNS/proxy.
    return new Promise((resolve, reject) => {
      const request = httpRequest({
        host: '127.0.0.1', port: service.port, path, method, signal, headers: { ...headers, Host: host },
      }, message => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(message.headers)) {
          if (typeof value === 'string') headers.set(name, value);
        }
        const status = message.statusCode;
        const empty = method === 'HEAD' || [204, 205, 304].includes(status);
        if (empty) message.resume();
        resolve(new Response(empty ? null : Readable.toWeb(message), { status, headers }));
      });
      request.on('error', reject);
      request.end();
    });
  };
}

export function observe(previous, checks, now) {
  const healthy = Object.values(checks).every(result => result === 'ok');
  const gap = now - previous.checkedAt;
  const continuous = gap >= 0 && gap <= maxGap && previous.failures > 0;
  const countFailure = !continuous || now - previous.countedAt >= minGap;
  const failures = healthy ? 0 : (continuous ? previous.failures : 0) + Number(countFailure);
  return {
    checkedAt: now,
    countedAt: !healthy && !countFailure ? previous.countedAt : now,
    lastHealthyAt: healthy ? now : previous.lastHealthyAt ?? null,
    firstFailedAt: healthy ? null : previous.firstFailedAt ?? now,
    lastIncident: healthy && previous.firstFailedAt ? {
      lastHealthyAt: previous.lastHealthyAt,
      firstFailedAt: previous.firstFailedAt,
      recoveredAt: now,
    } : previous.lastIncident ?? null,
    failures,
    checks,
  };
}

function matches(container, service, name) {
  return /^[\da-f]{64}$/.test(container?.id ?? '') &&
    /^sha256:[\da-f]{64}$/.test(container.image ?? '') &&
    container.labels?.['com.docker.compose.project'] === 'utilibre-microstudio' &&
    container.labels?.['com.docker.compose.service'] === service &&
    container.labels?.['com.docker.compose.oneoff'] === 'False' &&
    container.name === name;
}

// A gateway or edge failure does not justify restarting the application.
export function planRecovery({ service, publicCheck, origin, app, gateway, lastAttemptAt, attemptedIncident, held, now }) {
  if (publicCheck.failures < 3 || origin.failures < 3) return { action: 'none', reason: 'needs-three-failed-checks' };
  if (service !== 'microstudio') return { action: 'none', reason: 'shared-origin-requires-review' };
  if (held) return { action: 'none', reason: 'maintenance-hold' };
  if (attemptedIncident === publicCheck.firstFailedAt) return { action: 'none', reason: 'already-attempted-this-incident' };
  if (lastAttemptAt && now - lastAttemptAt < cooldown) return { action: 'none', reason: 'attempt-cooldown' };
  if (!matches(app, 'app', '/' + appName) ||
      !matches(gateway, 'gateway', '/' + gatewayName) ||
      app.networkMode !== `container:${gateway.id}` || gateway.status !== 'running') {
    return { action: 'none', reason: 'runtime-identity-or-gateway-unverified' };
  }
  if (app.status !== 'exited' || app.exitCode !== 1 || app.oomKilled !== false) {
    return { action: 'none', reason: 'no-confirmed-app-crash' };
  }
  if (publicCheck.checks.editor === 'ok' || origin.checks.editor === 'ok') {
    return { action: 'none', reason: 'partial-outage' };
  }
  return { action: 'start-existing', id: app.id, image: app.image };
}

async function isHeld() {
  try {
    await stat(maintenanceHold);
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return false;
  }
}

async function inspect(name) {
  // Select only the fields needed for identification. Never read or log env.
  const template = '{"id":{{json .Id}},"image":{{json .Image}},"name":{{json .Name}},"labels":{{json .Config.Labels}},"status":{{json .State.Status}},"oomKilled":{{json .State.OOMKilled}},"exitCode":{{json .State.ExitCode}},"networkMode":{{json .HostConfig.NetworkMode}}}';
  try {
    const { stdout } = await docker('docker', ['inspect', '--type', 'container', '--format', template, name], {
      timeout: 5000,
    });
    return JSON.parse(stdout);
  } catch {
    return null;
  }
}

const editorChecks = {
  microstudio: ['editor', 'editorBundle', 'preview', 'previewBundle'],
  'utilibre-vector': ['editor', 'editorBundle', 'wasmBundle'],
};

export function reportIssues(report, now = Date.now()) {
  const stale = 'Release availability monitoring is unavailable or stale';
  const fresh = time => Number.isSafeInteger(time) && time <= now + 60_000 && now - time <= 3 * interval;
  if (!Number.isSafeInteger(now) || !fresh(report?.checkedAt)) return [stale];
  const issues = [];
  // A new summary cannot refresh old observations. Keep unrelated outages visible.
  function failures(id, zone) {
    const row = report.services?.[id]?.[zone];
    const expected = id === 'priviblur' ? [zone === 'public' ? 'timeline' : 'robots'] : editorChecks[id];
    if (!fresh(row?.checkedAt) || !Number.isSafeInteger(row.failures) || row.failures < 0 ||
        !expected || expected.some(key => typeof row.checks?.[key] !== 'string' || !row.checks[key])) {
      if (!issues.includes(stale)) issues.push(stale);
      return null;
    }
    return row.failures;
  }
  const priviblur = report.services?.priviblur;
  const edge = failures('priviblur', 'public'), origin = failures('priviblur', 'origin');
  if (edge >= 2) issues.push('Anonymous trending journey failed: priviblur');
  if (origin >= 2) issues.push('Local application check failed: priviblur');
  if (priviblur?.incident != null && priviblur.attemptedIncident === priviblur.incident && (edge || origin)) {
    issues.push('Priviblur automatic recovery exhausted; operator review required');
  }
  const editors = services.flatMap(({ id }) => {
    const outside = failures(id, 'public'), inside = failures(id, 'origin');
    if (outside >= 2) return [`Release availability check failed: ${id}`];
    if (inside >= 2) return [`Release origin check failed: ${id}`];
    return [];
  });
  return issues.concat(editors);
}

// Availability mail has its own cooldown so advisory mail cannot defer it.
export function releaseNotifications(previous, issues, now = Date.now()) {
  const prior = previous?.notified ?? [];
  const stale = issues.some(issue => issue.includes('monitoring is unavailable'));
  const notified = stale
    ? [...new Set([...issues, ...prior])].sort()
    : [...new Set(issues)].sort();
  const opened = notified.filter(issue => !prior.includes(issue));
  const closed = prior.filter(issue => !notified.includes(issue));
  const due = (opened.length > 0 || closed.length > 0) &&
    (!previous?.sentAt || now - previous.sentAt >= 15 * 60_000);
  return { due, opened, closed, notified, sentAt: now };
}

export function notifyReleaseIssues(previous, issues, { send, acknowledge, now }) {
  const notification = releaseNotifications(previous, issues, now);
  if (!notification.due) return previous;
  const lines = [...notification.opened, ...notification.closed.map(issue => `Cleared: ${issue}`)];
  send('Utilibre release availability', lines.join('\n'));
  const accepted = { notified: notification.notified, sentAt: notification.sentAt };
  // Persist relay acceptance before a different notification can fail.
  acknowledge(accepted);
  return accepted;
}

export async function collect(previous = {}, dependencies = {}) {
  const now = dependencies.now ?? Date.now();
  const request = dependencies.request ?? requestFor;
  const readContainer = dependencies.inspect ?? inspect;
  const held = await (dependencies.held ?? isHeld)();
  const collectPriviblur = async () => {
    const old = previous.services?.priviblur ?? {};
    const checks = await (dependencies.samplePriviblur ?? samplePriviblur)();
    const publicCheck = observe(old.public ?? {}, checks.public, now);
    const origin = observe(old.origin ?? {}, checks.origin, now);
    const localFailure = possibleLocalOutage(checks.public.timeline) && checks.origin.robots === 'unreachable';
    const joint = observe(old.joint ?? {}, { outage: localFailure ? 'confirmed' : 'ok' }, now);
    const state = {
      public: publicCheck, origin, joint,
      incident: publicCheck.failures || origin.failures ? old.incident ?? now : null,
      attemptedIncident: old.attemptedIncident ?? null, lastAttemptAt: old.lastAttemptAt ?? null,
      lastResult: old.lastResult ?? null,
    };
    const runtime = joint.failures >= 2 && !held
      ? await (dependencies.priviblurRuntime ?? readPriviblurRuntime)() : null;
    state.plan = priviblurPlan(state, runtime, held, now);
    return ['priviblur', state];
  };
  const editorEntries = services.map(async service => {
    const old = previous.services?.[service.id] ?? {};
    const [publicChecks, originChecks] = await Promise.all([
      checkService(service, request(service, 'public')),
      checkService(service, request(service, 'origin')),
    ]);
    const publicCheck = observe(old.public ?? {}, publicChecks, now);
    const origin = observe(old.origin ?? {}, originChecks, now);
    let app, gateway;
    if (service.id === 'microstudio' && publicCheck.failures >= 3 && origin.failures >= 3 && !held) {
      [app, gateway] = await Promise.all([
        readContainer(appName), readContainer(gatewayName),
      ]);
    }
    const plan = planRecovery({
      service: service.id, publicCheck, origin, app, gateway, held, now,
      lastAttemptAt: old.lastAttemptAt, attemptedIncident: old.attemptedIncident,
    });
    return [service.id, {
      public: publicCheck, origin, plan,
      lastAttemptAt: old.lastAttemptAt ?? null,
      attemptedIncident: old.attemptedIncident ?? null,
      lastResult: old.lastResult ?? null,
    }];
  });
  const entries = await Promise.all([...editorEntries, collectPriviblur()]);
  return { mode: 'observe', checkedAt: now, services: Object.fromEntries(entries) };
}

export async function recover(report, { inspect, held, save, start, verify, sample, clock }) {
  const service = report.services.microstudio;
  if (service.plan.action !== 'start-existing') return 'no-action';
  const fresh = await sample();
  const [app, gateway] = await Promise.all([inspect(appName), inspect(gatewayName)]);
  const hold = await held();
  const now = clock();
  const current = planRecovery({
    service: 'microstudio',
    publicCheck: { ...service.public, checks: fresh.public },
    origin: { ...service.origin, checks: fresh.origin },
    lastAttemptAt: service.lastAttemptAt, attemptedIncident: service.attemptedIncident,
    app, gateway, held: hold, now,
  });
  if (current.action !== 'start-existing' || current.id !== service.plan.id ||
      current.image !== service.plan.image || now < report.checkedAt || now - report.checkedAt > 30_000) {
    return 'revalidation-failed';
  }
  service.lastAttemptAt = now;
  service.attemptedIncident = service.public.firstFailedAt;
  service.lastResult = 'attempt-started';
  // Persist the attempt before touching production so crashes cannot loop.
  await save(report);
  try {
    await start(current.id);
    const verified = await verify();
    if (verified) {
      for (const zone of ['origin', 'public']) {
        service[zone] = observe(service[zone], verified[zone], verified.checkedAt);
      }
    }
    service.lastResult = verified ? 'verified-recovered' : 'verification-failed';
  } catch {
    service.lastResult = 'start-or-verification-failed';
  }
  await save(report);
  return service.lastResult;
}

async function writeReport(file, report) {
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  await rename(temp, file);
}

// Share only the outcome and the time of the anonymous timeline probe.
// Never mount the recovery journal, runtime state or upstream response.
export function browsingObservation(report) {
  const sample = report?.services?.priviblur?.public;
  const time = sample?.checkedAt;
  const check = sample?.checks?.timeline;
  if (!Number.isSafeInteger(time) || time < 0 || time > 8.64e15) return { status: 'unknown' };
  const failed = check === tumblrRefusal || /^(?:http-[45]\d{2}|unreachable|unexpected-content)$/.test(check);
  const status = check === 'ok' ? 'operational' : failed ? 'degraded' : 'unknown';
  return { status, checkedAt: new Date(time).toISOString() };
}

export async function publishObservation(directory, report) {
  await mkdir(directory, { recursive: true, mode: 0o755 });
  await chmod(directory, 0o755);
  const file = directory + '/browsing.json';
  const temp = file + '.' + process.pid + '.tmp';
  await writeFile(temp, JSON.stringify(browsingObservation(report)) + '\n', { mode: 0o600, flag: 'wx' });
  await chmod(temp, 0o644);
  await rename(temp, file);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--check-only', '--observe', '--recover'].includes(args[0])) {
    throw Error('Specify --check-only, --observe, or --recover');
  }
  const mode = args[0];
  if (mode !== '--check-only' && process.env.UTILIBRE_SERVICE_RECOVERY_LOCKED !== '1') {
    await mkdir(stateDirectory, { recursive: true, mode: 0o700 });
    const { stdout } = await docker('flock', ['-n', `${stateDirectory}/lock`,
      'env', 'UTILIBRE_SERVICE_RECOVERY_LOCKED=1', process.execPath, fileURLToPath(import.meta.url), mode], {
      timeout: 80_000,
    });
    process.stdout.write(stdout);
    return;
  }
  const file = `${stateDirectory}/latest.json`;
  let previous;
  try {
    previous = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const report = await collect(previous);
  if (mode !== '--check-only') {
    await writeReport(file, report);
  }
  if (mode === '--recover') {
    const sample = async () => {
      const micro = services[0];
      const [origin, publicCheck] = await Promise.all(['origin', 'public'].map(zone => checkService(micro, requestFor(micro, zone))));
      return { origin, public: publicCheck, checkedAt: Date.now() };
    };
    const verify = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const verified = await sample();
        if ([verified.origin, verified.public].every(check => Object.values(check).every(value => value === 'ok'))) {
          return verified;
        }
        if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 3000));
      }
      return null;
    };
    report.mode = 'recovery';
    report.outcome = await recover(report, {
      inspect, held: isHeld, save: value => writeReport(file, value), verify, sample, clock: Date.now,
      start: id => docker('docker', ['start', id], { timeout: 12_000 }),
    });
    // Give each production action its own bounded timer invocation.
    report.priviblurOutcome = report.outcome === 'no-action'
      ? await recoverPriviblur(report.services.priviblur, { held: isHeld, observe, save: () => writeReport(file, report) })
      : 'deferred';
    await writeReport(file, report);
    if (!['no-action', 'verified-recovered', 'release-lock-busy', 'deferred'].includes(report.priviblurOutcome)) process.exitCode = 1;
    if (!['no-action', 'verified-recovered'].includes(report.outcome)) process.exitCode = 1;
  }
  if (mode === '--recover') await publishObservation(stateDirectory + '/public', report);
  console.log(JSON.stringify(report, null, mode === '--check-only' ? 2 : undefined));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.stderr?.trim() || error.message);
    process.exitCode = 1;
  });
}
