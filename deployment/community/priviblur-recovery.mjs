import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { open, readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const project = 'utilibre-priviblur';
const roles = ['priviblur', 'cache', 'gateway'];
const network = 'utilibre-priviblur_tumblr';
const address = '172.29.73.10';
const chain = 'UTILIBRE-TUMBLR-OUT';
const releaseLock = '/var/lib/utilibre-maintenance/package-release.lock';
const hour = 3600_000;

export function completeTimeline(html) {
  if (typeof html !== 'string' || !/<\/html>\s*$/i.test(html)) return false;
  // The reader nests the permalink inside its post. Two cards with swapped
  // destinations have the same set of IDs as two working cards.
  let depth = 0, postDepth = 0, post;
  for (const [tag, name] of html.matchAll(/<(\/?div|a)(?=[\s>])[^>]*>/gi)) {
    if (name.toLowerCase() === 'div') {
      depth++;
      const id = tag.match(/\sdata-post-id="(\d+)"/i)?.[1];
      if (id) { post = id; postDepth = depth; }
    } else if (name.toLowerCase() === '/div') {
      if (depth === postDepth) post = undefined;
      if (depth > 0) depth--;
    } else if (post && tag.match(/\shref="\/[\w-]+\/(\d{5,})(?:\/[^"]*)?"/i)?.[1] === post) {
      return true;
    }
  }
  return false;
}

export function failedTimeline(check) {
  return typeof check === 'string' &&
    /^(?:http-[45]\d{2}|http-500-tumblr-[45]\d{2}|unreachable|unexpected-content)$/.test(check);
}

// Keep only a bounded verdict. A normal post can quote the error text.
export function probeResult(stdout, local = false) {
  const pos = stdout.lastIndexOf('\n');
  const status = stdout.slice(pos + 1);
  if (pos < 0 || !/^[1-5]\d{2}$/.test(status)) return 'probe-error';
  const body = stdout.slice(0, pos);
  if (!local && status === '500' && /<\/html>\s*$/i.test(body) &&
      /<title>\s*Error - Priviblur\s*<\/title>/i.test(body) &&
      !/\bdata-post-id=/i.test(body)) {
    // The pinned extractor wraps non-JSON upstream failures in HTTP 500.
    const upstream = body.match(/<h1\b[^>]*>\s*Non 200 status code\. Tumblr returned ([45]\d{2})\s*<\/h1>/i);
    if (upstream) return 'http-500-tumblr-' + upstream[1];
  }
  if (status !== '200') return 'http-' + status;
  const valid = local ? /^User-agent:\s*\*\s+Disallow:\s*\/\s*$/im.test(body) : completeTimeline(body);
  return valid ? 'ok' : 'unexpected-content';
}

export function possibleLocalOutage(timeline) {
  // A direct refusal or rate limit identifies no particular upstream.
  // Neither it nor a recognized provider error counts toward a local restart.
  if (timeline === 'http-403' || timeline === 'http-429') return false;
  return typeof timeline === 'string' && /^(?:unreachable|unexpected-content|http-\d{3})$/.test(timeline);
}

async function probe(url, local = false) {
  try {
    const args = ['--silent', '--show-error', '--compressed', '--max-time', local ? '3' : '8',
      '--max-filesize', '2097152', '--write-out', '\n%{http_code}', url];
    if (local) args.unshift('--noproxy', '*');
    const { stdout } = await exec('curl', args, { maxBuffer: 2097200, timeout: 9500 });
    return probeResult(stdout, local);
  } catch (error) {
    return [7, 28].includes(error.code) ? 'unreachable' : 'probe-error';
  }
}

export async function samplePriviblur() {
  const [timeline, robots] = await Promise.all([
    probe('https://tumblr.utilibre.org/explore/trending'),
    probe('http://' + address + ':8000/robots.txt', true),
  ]);
  return { public: { timeline }, origin: { robots } };
}

async function command(program, args) {
  const { stdout } = await exec(program, args, { timeout: 5000 });
  return stdout.trim();
}

export async function readPriviblurRuntime() {
  // Select runtime identity fields only; omit environment and healthcheck output.
  const template = '{"id":{{json .Id}},"image":{{json .Image}},"name":{{json .Name}},"role":{{json (index .Config.Labels "com.docker.compose.service")}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"oneoff":{{json (index .Config.Labels "com.docker.compose.oneoff")}},"status":{{json .State.Status}},"health":{{if (index .State "Health")}}{{json .State.Health.Status}}{{else}}null{{end}},"streak":{{if (index .State "Health")}}{{.State.Health.FailingStreak}}{{else}}0{{end}},"oom":{{.State.OOMKilled}},"pid":{{.State.Pid}},"started":{{json .State.StartedAt}},"networks":{{json .NetworkSettings.Networks}}}';
  try {
    const lines = await command('docker', ['inspect', '--type', 'container', '--format', template,
      ...roles.map(role => project + '-' + role + '-1')]);
    const containers = lines.split('\n').map(line => JSON.parse(line));
    const app = containers[0];
    const netId = app.networks[network]?.NetworkID;
    if (containers.length !== roles.length || !/^[a-f0-9]{64}$/.test(netId) ||
        containers.some((c, i) => c.role !== roles[i] || c.name !== '/' + project + '-' + roles[i] + '-1' ||
          c.project !== project || c.oneoff !== 'False' || c.status !== 'running' ||
          !/^[a-f0-9]{64}$/.test(c.id) || !/^sha256:[a-f0-9]{64}$/.test(c.image) ||
          !Number.isFinite(Date.parse(c.started)) || Object.keys(c.networks).length !== 1 ||
          c.networks[network]?.NetworkID !== netId) ||
        app.networks[network].IPAddress !== address || containers[1].networks[network].IPAddress !== '172.29.73.11') return null;

    const cgroup = '/system.slice/docker-' + app.id + '.scope';
    if (!(await readFile('/proc/' + app.pid + '/cgroup', 'utf8')).split('\n').includes('0::' + cgroup)) return null;
    const [events, tcp4, tcp6, firewall] = await Promise.all([
      readFile('/sys/fs/cgroup' + cgroup + '/memory.events', 'utf8'),
      ...['tcp', 'tcp6'].map(file => readFile('/proc/' + app.pid + '/net/' + file, 'utf8')),
      command('iptables', ['-w', '2', '-S', chain]),
      command('iptables', ['-w', '2', '-C', 'DOCKER-USER', '-s', address, '-j', chain]),
      command('iptables', ['-w', '2', '-C', 'INPUT', '-s', address, '-m', 'conntrack', '--ctstate', 'NEW', '-j', 'DROP']),
    ]);
    // Exact installed rules from priviblur-firewall.sh. A changed policy needs review.
    if (createHash('sha256').update(firewall + '\n').digest('hex') !==
        'ed31edbf219eff1e8cc2e586c7a17064b5104536e44acfabba4ad4df7ab9c67e') return null;
    const active = (tcp4 + '\n' + tcp6).split('\n').filter(line => {
      const [, local, , state] = line.trim().split(/\s+/);
      return local?.endsWith(':1F40') && state === '01'; // server port 8000, ESTABLISHED
    }).length;
    return {
      id: app.id, image: app.image, started: app.started, health: app.health, streak: app.streak, oom: app.oom,
      kills: Number(/^oom_kill (\d+)$/m.exec(events)?.[1]), active, network: netId,
      peers: containers.slice(1).map(c => [c.id, c.image, c.started, c.networks[network].IPAddress]).flat(),
    };
  } catch {
    return null;
  }
}

export function priviblurPlan(state, runtime, held, now) {
  const { public: edge, origin, joint } = state;
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(state.incident) || state.incident > now ||
      ![edge, origin, joint].every(sample => Number.isSafeInteger(sample?.failures) && sample.failures >= 2) ||
      !possibleLocalOutage(edge.checks?.timeline) ||
      origin.checks?.robots !== 'unreachable') return { action: 'none', reason: 'needs-sustained-public-and-local-failure' };
  if (held !== false) return { action: 'none', reason: 'maintenance-hold' };
  if (state.attemptedIncident === state.incident) return { action: 'none', reason: 'attempt-exhausted' };
  if (state.lastAttemptAt != null && (!Number.isSafeInteger(state.lastAttemptAt) || now - state.lastAttemptAt < hour)) return { action: 'none', reason: 'cooldown' };
  if (!runtime || runtime.health !== 'unhealthy' || runtime.oom !== true || runtime.active !== 0 ||
      !Number.isSafeInteger(runtime.streak) || runtime.streak < 3 ||
      !Number.isSafeInteger(runtime.kills) || runtime.kills < 1 ||
      !Array.isArray(runtime.peers) || !runtime.peers.length ||
      ![runtime.id, runtime.image, runtime.network, runtime.started, ...runtime.peers].every(v => typeof v === 'string' && v)) return { action: 'none', reason: 'idle-local-oom-unconfirmed' };
  const { id, image, started, peers, network } = runtime;
  return { action: 'restart-existing', id, image, started, peers, network };
}

export async function withReleaseLock(action, file = releaseLock) {
  // flock on an inherited descriptor locks the same open-file description until close.
  const handle = await open(file, 'r');
  try {
    const lock = spawnSync('flock', ['-xn', '-E', '75', '3'], { stdio: ['ignore', 'ignore', 'pipe', handle.fd] });
    if (lock.status === 75) return 'release-lock-busy';
    if (lock.status !== 0) throw Error('Could not acquire Priviblur release lock');
    return await action();
  } finally {
    await handle.close();
  }
}

export async function recoverPriviblur(state, { locked = withReleaseLock, sample = samplePriviblur,
  runtime = readPriviblurRuntime, restart = id => exec('docker', ['restart', '--time', '10', id], { timeout: 20_000 }),
  clock = Date.now, held, save, observe }) {
  if (state.plan.action !== 'restart-existing') return 'no-action';
  return locked(async () => {
    const fresh = await sample();
    const [current, hold] = await Promise.all([runtime(), held()]);
    const now = clock();
    const prior = { attemptedIncident: state.attemptedIncident, lastAttemptAt: state.lastAttemptAt };
    const plan = structuredClone(state.plan);
    const valid = (snapshot, maintenance, at) => {
      const proposed = priviblurPlan({ ...state, ...prior,
        public: { ...state.public, checks: fresh.public }, origin: { ...state.origin, checks: fresh.origin } },
        snapshot, maintenance, at);
      return [state.public, state.origin, state.joint].every(({ checkedAt }) =>
        Number.isSafeInteger(checkedAt) && checkedAt <= at && at - checkedAt <= 45_000) &&
        JSON.stringify(proposed) === JSON.stringify(plan);
    };
    if (!valid(current, hold, now)) return 'revalidation-failed';
    state.attemptedIncident = state.incident;
    state.lastAttemptAt = now;
    state.lastResult = 'attempt-started';
    await save();
    try {
      // A slow journal write can overlap a maintenance hold or new traffic.
      const [latest, maintenance] = await Promise.all([runtime(), held()]);
      const at = clock();
      if (at < now || !valid(latest, maintenance, at)) {
        Object.assign(state, prior, { lastResult: 'revalidation-failed' });
      } else {
        await restart(plan.id);
        const [after, checks] = await Promise.all([runtime(), sample()]);
        if (!after || after.id !== plan.id || after.image !== plan.image ||
            !after.started || after.started === plan.started || after.network !== plan.network ||
            after.health !== 'healthy' || after.oom !== false || after.streak !== 0 ||
            JSON.stringify(after.peers) !== JSON.stringify(plan.peers)) {
          state.lastResult = 'restart-verification-failed';
        } else {
          for (const zone of ['origin', 'public']) state[zone] = observe(state[zone], checks[zone], clock());
          state.lastResult = checks.origin.robots === 'ok' && checks.public.timeline === 'ok'
            ? 'verified-recovered' : 'restart-verification-failed';
          if (state.lastResult === 'verified-recovered') {
            state.incident = null;
            state.joint = observe(state.joint, { outage: 'ok' }, clock());
          }
        }
      }
    } catch {
      state.lastResult = 'restart-verification-failed';
    }
    await save();
    return state.lastResult;
  });
}
