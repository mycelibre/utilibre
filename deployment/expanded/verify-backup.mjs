import { fileURLToPath } from 'node:url';
import { beginVerification } from '../storagebox/completion.mjs';
// Restore into an isolated, disposable container; no production volumes or network.
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, realpathSync, writeFileSync } from 'node:fs';
const target = realpathSync(process.argv[2] || '');
const resumeOnly = process.argv.includes('--resume-only');
if (!/^\/opt\/utilibre\/expanded-backups\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(target)) throw Error('Pass an exact expanded-backups snapshot directory');
const publish = beginVerification('expanded', target);
execFileSync('sha256sum', ['--check', 'SHA256SUMS'], { cwd: target, stdio: 'inherit' });
// Same reviewed PostgreSQL 17.11 engine/helper as the deployed databases.
// Maintenance fixtures are not production roles; the live image remains covered
// by the normal scan. Do not reuse the older vulnerable restore-helper image.
const name = `maintenance-expanded-restore-check-${process.pid}`;
const image = 'sha256:34bce7234d7454085fd6131efd1471061e0e36e47e83baa4cd56ec9fbf1d63c3';
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' });
let created = false;
try {
  docker('run', '-d', '--name', name, '--network', 'none', '--memory', '512m', '--cpus', '1', '--pids-limit', '128', '--log-driver', 'none', '--security-opt', 'no-new-privileges:true', '--tmpfs', '/var/lib/postgresql/data:rw,nosuid,nodev,size=256m', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', image);
  created = true;
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try { docker('exec', name, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'); ready = true; break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!ready) throw Error('Restore container did not become ready');
  for (const db of resumeOnly ? ['resume'] : ['resume', 'penpot']) {
    docker('exec', name, 'createdb', '-U', 'postgres', db);
    const fd = openSync(`${target}/${db}.dump`, 'r');
    try { execFileSync('docker', ['exec', '-i', name, 'pg_restore', '-U', 'postgres', '-d', db, '--no-owner', '--no-acl', '--exit-on-error'], { stdio: [fd, 'pipe', 'pipe'] }); }
    finally { closeSync(fd); }
    const count = docker('exec', name, 'psql', '-U', 'postgres', '-d', db, '-Atc', "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'").trim();
    if (!/^\d+$/.test(count) || Number(count) < 1) throw Error(`No tables restored for ${db}`);
    console.log(`${db}: restored ${count} tables`);
  }
  if (!resumeOnly) execFileSync('python3', [
    '-IB', fileURLToPath(new URL('./verify-sqlite.py', import.meta.url)), `${target}/files.tar.gz`,
  ], {stdio: ['ignore', 'ignore', 'pipe']});
  writeFileSync(`${target}/RESTORE-VERIFIED.txt`, `${new Date().toISOString()}\n${resumeOnly ? 'Resume-only PostgreSQL restore passed.' : 'PostgreSQL restore and SQLite integrity checks passed.'} File archive extraction is not a full end-user workflow test.\n`, { mode: 0o600 });
  console.log('Restore check passed. Backup is still on this VM, not off-site.');
} finally {
  if (created) docker('rm', '-f', name);
}

if (!resumeOnly) publish();
