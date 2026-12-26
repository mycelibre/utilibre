// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {renameSync, chmodSync, chownSync, copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parent} from './prepare.mjs';

const image = process.argv[2];
assert.equal(process.argv.length, 3);
assert.match(image, /^sha256:[a-f0-9]{64}$/);
assert.notEqual(image, parent);
assert.equal(process.getuid(), 0, 'Local Docker fixture requires ownership of disposable mounts');
const root = realpathSync(process.env.TMPDIR || '.');
assert.ok(root.startsWith('/var/tmp/codex/') && !root.includes(':'));
const docker = (args, input) => execFileSync('docker',
  ['--host', 'unix:///var/run/docker.sock', ...args],
  {input, stdio: ['pipe', 'pipe', 'ignore'], timeout: 70000, encoding: 'utf8'}).trim();
const store = mkdtempSync(join(root, 'kuma-isolated-'));
const pass = randomBytes(32).toString('hex');
let active;
try {
  for (const dir of ['tmp','data']) {
    const path = join(store, dir);
    mkdirSync(path, {mode:0o700});
    chownSync(path, 1000, 1000);
  }
  writeFileSync(join(store, 'data/.isolated-kuma-driver'), '', {flag:'wx'});
  copyFileSync(new URL('fixture.cjs', import.meta.url), join(store, 'fixture.cjs'));
  chmodSync(join(store, 'fixture.cjs'), 0o444);
  for (const [phase, id] of [['initial',parent], ['candidate',image], ['rollback',parent], ['reapply',image]]) {
    active = docker(['create', '--network=none', '--pull=never', '--user=1000:1000', '--read-only',
      '--memory=768m', '--cpus=1', '--pids-limit=120', '--cap-drop=ALL', '--log-driver=none',
      '--security-opt=no-new-privileges', '-e', 'UPTIME_KUMA_DB_TYPE=sqlite',
      '-e', 'UPTIME_KUMA_HOST=127.0.0.1', '-e', 'UPTIME_KUMA_PORT=3001',
      '-v', store+'/data:/app/data', '-v', store+'/tmp:/tmp', '-v', store+'/fixture.cjs:/app/fixture.cjs:ro', id]);
    assert.match(active, /^[a-f0-9]{64}$/);
    docker(['start', active]);
    docker(['exec', '-i', active, 'node', '/app/fixture.cjs', phase], pass);
    docker(['stop', '-t', '12', active]);
    assert.equal(docker(['inspect', '-f', '{{.State.ExitCode}}', active]), '0');
    docker(['rm', '-v', active]);
    active = undefined;
    if (phase === 'initial') {
      // Prove the candidate can open an independent SQLite backup. Keep the
      // original tree untouched, including any WAL, until the exercise ends.
      const source = join(store, 'original');
      const target = join(store, 'data');
      renameSync(target, source);
      mkdirSync(target, {mode:0o700});
      writeFileSync(join(target, '.isolated-kuma-driver'), '', {flag:'wx'});
      execFileSync('python3', ['-IB', '-c', `
import sqlite3, sys
from contextlib import closing
from pathlib import Path
with closing(sqlite3.connect(Path(sys.argv[1]).as_uri()+'?mode=ro', uri=True)) as src, closing(sqlite3.connect(sys.argv[2])) as dst:
    src.backup(dst)
    if dst.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
        raise ValueError('integrity')
    if dst.execute('SELECT type FROM monitor ORDER BY type').fetchall() != [('http',), ('port',)]:
        raise ValueError('inventory')
`, join(source, 'kuma.db'), join(target, 'kuma.db')], {timeout:15000});
      chownSync(join(target, 'kuma.db'), 1000, 1000);
      chownSync(target, 1000, 1000);
    }
    console.log(phase + ' passed');
  }
} finally {
  if (active && /^[a-f0-9]{64}$/.test(active)) docker(['rm', '-fv', active]);
  rmSync(store, {recursive:true, force:true});
}
