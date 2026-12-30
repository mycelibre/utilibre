// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// An existing temporary review can become invalid before the image changes.
// Return only booleans. Never export monitor destinations or command lines.
import {execFileSync} from 'node:child_process';
import {lstatSync, readFileSync, realpathSync} from 'node:fs';
import {createRequire} from 'node:module';

const service = 'utilibre-community-uptime-kuma-1';
const data = '/opt/utilibre/community-data/kuma';
const issues = new Map([
  ['CVE-2026-150135', 'sudo'],
  ['CVE-2026-150442', 'tedious'],
  ['CVE-2026-126837', 'mongodb'],
]);

function docker(...args) {
  return execFileSync('docker', ['--host', 'unix:///var/run/docker.sock', ...args], {
    encoding: 'utf8', timeout: 5000, maxBuffer: 65536, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function inspect() {
  const format = ['.Id', '.Image', '.State.Pid', '.State.StartedAt', '.State.Running',
    '.State.Health.Status', '.HostConfig.Privileged', '.HostConfig.ReadonlyRootfs']
    .map(field => '{{' + field + '}}').join('\n') +
    '\n{{range .Mounts}}{{.Type}} {{.Destination}} {{.Source}}{{println}}{{end}}';
  const state = docker('container', 'inspect', '--format', format, service);
  const [id, image, pid, started, ...rest] = state.split('\n');
  if (!/^[0-9a-f]{64}$/.test(id) || !/^sha256:[0-9a-f]{64}$/.test(image) ||
      !/^[1-9]\d*$/.test(pid) || !Number.isFinite(Date.parse(started)) ||
      rest.join('\n') !== 'true\nhealthy\nfalse\ntrue\nbind /app/data ' + data) {
    throw Error('Unexpected Kuma runtime');
  }
  return {state, image, pid};
}

export function onlyWebAndPort(db) {
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=250');
  const table = db.prepare("SELECT type FROM sqlite_schema WHERE name='monitor'").get();
  if (table?.type !== 'table') return false;
  const row = db.prepare(`SELECT count(*) AS total,
    count(CASE WHEN type COLLATE BINARY IN ('http','port') THEN 1 END) AS allowed
    FROM monitor`).get();
  return row.total > 0 && row.total === row.allowed;
}

function monitors() {
  const file = data + '/kuma.db';
  if (realpathSync(data) !== data || !['', '-wal', '-shm'].every(suffix =>
    lstatSync(file + suffix).isFile())) return false;
  // Open the live WAL read-only. Immutable mode could miss recent changes.
  const {DatabaseSync} = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(file, {readOnly: true, enableDoubleQuotedStringLiterals: false});
  try { return onlyWebAndPort(db); } finally { db.close(); }
}

export function loggingOff(pid, processes, sockets) {
  const [header, ...lines] = processes.trim().split('\n');
  if (!/^PID\s+COMMAND$/.test(header) || !lines.some(line => line.trim().split(/\s+/)[0] === pid)) return false;
  if (!lines.every(line => /^\s*\d+\s+\S+/.test(line) && !line.includes('sudo_logsrvd'))) return false;
  return ['tcp', 'tcp6'].every(proto => {
    const [head, ...rows] = sockets(proto).trim().split('\n');
    return /^sl\s+local_address\s+/.test(head) && rows.every(row => {
      const [, address, , state] = row.trim().split(/\s+/);
      const width = proto === 'tcp' ? 8 : 32;
      if (!/^[0-9A-F]+:[0-9A-F]{4}$/.test(address) || address.length !== width + 5 ||
          !/^[0-9A-F]{2}$/.test(state)) return false;
      return state !== '0A' || parseInt(address.slice(-4), 16) !== 30343;
    });
  });
}

function daemon(pid) {
  return loggingOff(pid, docker('top', service, '-eo', 'pid,comm'),
    proto => readFileSync('/proc/' + pid + '/net/' + proto, 'utf8'));
}

// Run only after applying existing exact, unexpired decisions. A passing
// observation cannot approve, renew or transfer a decision to a new image.
export function recheckKuma(items, complete, probes = {inspect, monitors, daemon}) {
  const selected = items.filter(row => row.status === 'mitigated' && row.scope === 'runtime-image' &&
    issues.has(row.id) && issues.get(row.id) === row.package && row.containers.includes(service));
  if (!selected.length) return items;
  const valid = new Set();
  if (complete) {
    try {
      const {state, image, pid} = probes.inspect();
      for (const row of selected) {
        if (row.artifact !== image || row.containers.length !== 1) continue;
        try {
          // The MongoDB review relies on both runtime conditions.
          if (row.package !== 'sudo' && probes.monitors() !== true) continue;
          if (row.package !== 'tedious' && probes.daemon(pid) !== true) continue;
          valid.add(row);
        } catch { /* Missing evidence reopens this record only. */ }
      }
      if (probes.inspect().state !== state) valid.clear();
    } catch { valid.clear(); }
  }
  const rejected = new Set(selected.filter(row => !valid.has(row)));
  return items.map(row => rejected.has(row) ? {...row, status: 'needs-review', decision: undefined} : row);
}
