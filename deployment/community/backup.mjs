// Online snapshots using PostgreSQL pg_dump and SQLite's backup API.
import { checkMembers } from '../storagebox/completion.mjs';
import { tarExecutable, aclTarOptions } from '../pack/acl-tar.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, openSync, closeSync, writeFileSync, existsSync } from 'node:fs';
const target = `/opt/utilibre/community-backups/${new Date().toISOString().replace(/[:.]/g, '-')}`;
mkdirSync(target, { recursive: true, mode: 0o700 });
function capture(name, cmd, args) {
  const fd = openSync(`${target}/${name}`, 'wx', 0o600);
  try { execFileSync(cmd, args, { stdio: ['ignore', fd, 'pipe'] }); }
  finally { closeSync(fd); }
}
capture('rallly.dump', 'docker', ['exec', 'utilibre-community-rallly-db-1', 'pg_dump', '-U', 'rallly', '-d', 'rallly', '-Fc']);
capture('pollaris.dump', 'docker', ['exec', 'utilibre-pollaris-pollaris-db-1', 'pg_dump', '-U', 'pollaris', '-d', 'pollaris', '-Fc']);
capture('pollaris-private.tar.gz', tarExecutable, [...aclTarOptions, '-czf', '-', '-C', '/opt/utilibre/community-data', 'pollaris-private', 'pollaris-var/share']);
const files = ['rallly.dump', 'pollaris.dump', 'pollaris-private.tar.gz', 'private-config.tar.gz'];
for (const [source, filename] of [
  ['/opt/utilibre/community-data/fmd-db/fmd.sqlite', 'fmd.sqlite'],
  ['/opt/utilibre/community-data/kuma/kuma.db', 'kuma.sqlite'],
  ['/opt/utilibre/mumble/data/mumble-server.sqlite', 'mumble.sqlite'],
]) {
  execFileSync('python3', ['-c', `import sqlite3,sys,os
os.umask(0o077)
src=sqlite3.connect('file:'+sys.argv[2]+'?mode=ro',uri=True)
dst=sqlite3.connect(sys.argv[1])
src.backup(dst)
if dst.execute('PRAGMA integrity_check').fetchall()!=[('ok',)]: raise ValueError('integrity')
dst.close();src.close()`, `${target}/${filename}`, source]);
  files.push(filename);
}
capture('private-config.tar.gz', tarExecutable, [...aclTarOptions, '-czf', '-', '-C', '/home/ubuntu/freetools', 'deployment/community/.env.rallly', 'secrets/uptime-kuma-admin.json', '-C', '/opt/utilibre/community-data', 'fmd-private', 'degoog-private', 'degoog']);
const additions = ['mumble/runtime.env', 'kittygram/runtime.env'].filter(file => existsSync(`/opt/utilibre/${file}`));
if (additions.length) {
  capture('additional-private-config.tar.gz', tarExecutable, [...aclTarOptions, '-czf', '-', '-C', '/opt/utilibre', ...additions]);
  files.push('additional-private-config.tar.gz');
}
if (existsSync('/opt/utilibre/community-data/binternet-tor/binternet/hostname')) {
  capture('binternet-onion-identity.tar.gz', tarExecutable, [...aclTarOptions, '-czf', '-', '-C', '/opt/utilibre/community-data/binternet-tor', 'binternet']);
  files.push('binternet-onion-identity.tar.gz');
}
checkMembers('community', files);
writeFileSync(`${target}/SHA256SUMS`, execFileSync('sha256sum', files, { cwd: target }), { mode: 0o600 });
console.log(target);
