import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {access, chown, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';

process.umask(0o077);
const [snapshot, candidate] = process.argv.slice(2);
assert.match(snapshot || '', /^\/opt\/utilibre\/(?:wallabag-backups|pack-backups)\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/);
if (candidate) assert.match(candidate, /^sha256:[a-f0-9]{64}$/);
await access(snapshot + '/COMPLETE');
execFileSync('sha256sum', ['-c', 'SHA256SUMS'], {cwd: snapshot, stdio: 'ignore'});
const temp = await mkdtemp('/opt/utilibre/wallabag-restore-');
try {
  const data = temp + '/data';
  const database = data + '/db/wallabag.sqlite';
  await mkdir(data + '/db', {recursive: true, mode: 0o700});
  execFileSync('openssl', ['cms', '-decrypt', '-binary', '-inform', 'DER', '-in', snapshot + '/wallabag.sqlite.cms',
    '-inkey', '/opt/utilibre/pack-backup-key/private.pem', '-out', database], {stdio: 'ignore'});
  for (const path of [data, data + '/db', database]) await chown(path, 4007, 4007);

  const runtime = JSON.parse(execFileSync('docker', ['inspect', 'utilibre-wallabag-app-1'], {encoding: 'utf8'}))[0];
  const env = runtime.Config.Env.filter(value => !value.startsWith('APP_SECRET='));
  assert(env.every(value => /^[A-Za-z_][A-Za-z0-9_]*=/.test(value) && !/[\r\n]/.test(value)));
  await writeFile(temp + '/runtime.env', env.join('\n') + '\n', {mode: 0o600, flag: 'wx'});

  function php(image, code, input) {
    return execFileSync('docker', ['run', '--pull=never', '--rm', '-i', '--network=none', '--read-only',
      '--user=4007:4007', '--memory=384m', '--cpus=0.75', '--pids-limit=32', '--cap-drop=ALL',
      '--security-opt=no-new-privileges', '--log-driver=none', '--env-file=/opt/utilibre/pack-secrets/wallabag.env',
      '--env-file=' + temp + '/runtime.env', '--tmpfs=/tmp:rw,nosuid,nodev,noexec,size=16m,mode=1777',
      '--tmpfs=/app/var:rw,nosuid,nodev,size=64m,uid=4007,gid=4007,mode=0700',
      '-v', data + ':/app/data', '--entrypoint=php', image, '-r', code],
      {input: JSON.stringify(input), encoding: 'utf8', timeout: 90000}).trim();
  }
  async function script(name) {
    return (await readFile(new URL(name, import.meta.url), 'utf8')).replace(/^<\?php/, '');
  }
  let fixture;
  try {
    fixture = JSON.parse(await readFile('/opt/utilibre/pack-secrets/wallabag-smoke.json', 'utf8'));
    assert(fixture.syntheticOnly && /^qa-wallabag-[0-9]{10}-a$/.test(fixture.a));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const fixtureState = php(runtime.Image, `
    $db = new PDO('sqlite:/app/data/db/wallabag.sqlite');
    if ($db->query('PRAGMA integrity_check')->fetchColumn() !== 'ok' || $db->query('PRAGMA foreign_key_check')->fetch()) exit(1);
    $query = $db->prepare('SELECT count(*) FROM wallabag_user WHERE username = ?');
    $query->execute([json_decode(stream_get_contents(STDIN), true)['username']]);
    echo $query->fetchColumn();
  `, {username: fixture?.a || ''});
  assert(['0', '1'].includes(fixtureState));
  if (fixtureState === '0') {
    // Older backups may contain the original canary. For a retired canary, seed only the decrypted disposable copy.
    const prefix = 'qa-wallabag-' + Math.floor(Date.now() / 1000);
    fixture = {a: prefix + '-a', b: prefix + '-b', password: randomBytes(32).toString('hex'), action: 'seed'};
    const created = JSON.parse(php(candidate || runtime.Image, await script('./smoke-fixture.php'), fixture));
    assert(created.syntheticOnly && Number.isSafeInteger(created.entryId));
    Object.assign(fixture, created);
    console.log('Created a synthetic MFA account and article in the isolated restore.');
  }
  const check = await script('./check-restored.php');
  for (const image of new Set([candidate || runtime.Image, runtime.Image])) {
    console.log(php(image, check, fixture));
  }
} finally {
  assert.match(temp, /^\/opt\/utilibre\/wallabag-restore-[A-Za-z0-9]+$/);
  await rm(temp, {recursive: true});
}
