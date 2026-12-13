import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdir, open, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function launch({bundle, anchor, app, directory, data, uploads, base, role='wishlist', overrides={}}) {
  const spec = JSON.parse(await readFile(path.join(bundle, 'config.json')));
  const wishlist = role==='wishlist';
  const [uid,gid] = wishlist ? [1000,1000] : [100,101];
  assert.deepEqual(spec.process.args, wishlist ? ['sh', '/usr/local/bin/wishlist-entrypoint'] : ['docker-entrypoint.sh','./docker-start.sh']);
  assert.equal(spec.process.cwd, wishlist ? '/usr/src/app' : '/app');
  assert.equal(spec.process.user.uid, uid);
  assert.equal(spec.process.user.gid, gid);
  spec.root.path = path.join(bundle, 'rootfs');
  spec.root.readonly = true;
  spec.process.terminal = false;
  spec.process.noNewPrivileges = true;
  for (const list of Object.keys(spec.process.capabilities)) spec.process.capabilities[list] = [];
  const settings = wishlist ? { ORIGIN: base, DEFAULT_CURRENCY: 'USD', MAX_IMAGE_SIZE: '1048576', LOG_LEVEL: 'warn',
    PRISMA_HIDE_UPDATE_MESSAGE: '1', CHECKPOINT_DISABLE: '1', NODE_OPTIONS: '--max-old-space-size=384',
    XDG_CONFIG_HOME: '/tmp/caddy-config', XDG_DATA_HOME: '/tmp/caddy-data' } : {};
  const env = new Map(spec.process.env.map(item => [item.slice(0, item.indexOf('=')), item]));
  for (const [k,v] of Object.entries({...settings,...overrides})) env.set(k, `${k}=${v}`);
  spec.process.env = [...env.values()];
  spec.linux.namespaces.find(ns => ns.type === 'network').path = `/proc/${anchor.State.Pid}/ns/net`;
  spec.linux.cgroupsPath = app;
  spec.linux.resources = { ...spec.linux.resources, memory: { limit: (wishlist ? 512 : 768) * 1024**2 }, pids: { limit: 128 } };
  const bind = (source, destination, writable = false) => ({type:'bind', source, destination,
    options:['rbind','nosuid','nodev',writable?'rw':'ro']});
  const applicationMounts=wishlist ? [bind(data, '/usr/src/app/data', true), bind(uploads, '/usr/src/app/uploads', true)] :
    [{type:'tmpfs',source:'tmpfs',destination:'/app/apps/web/.next/cache',options:['rw','nosuid','nodev','noexec','size=64m','uid=1001','gid=1001']}];
  const mounts = [...applicationMounts,bind(anchor.HostsPath, '/etc/hosts'), bind(anchor.ResolvConfPath, '/etc/resolv.conf'),
    {type:'tmpfs',source:'tmpfs',destination:'/tmp',options:['rw','nosuid','nodev','noexec','size=64m','mode=1777']}];
  spec.mounts = [...spec.mounts.filter(m => !mounts.some(n => m.destination===n.destination)), ...mounts];
  await mkdir(directory, {mode:0o700});
  await writeFile(path.join(directory,'config.json'),JSON.stringify(spec),{mode:0o600});
  const state=['--root',path.join(directory,'state')];
  const logPath=path.join(directory,`${role}-runtime.log`);
  const log=await open(logPath,'w',0o600);
  try { spawn('runc',[...state,'run','--bundle',directory,app],{stdio:['ignore',log.fd,log.fd]}); }
  finally { await log.close(); }
  return {
    logs:logPath,
    command: (...args) => execFileSync('runc',[...state,'exec','--user',`${uid}:${gid}`,app,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:20000}).trim(),
    close() {
      spawnSync('runc',[...state,'kill',app,'TERM'],{stdio:'ignore',timeout:10000});
      spawnSync('runc',[...state,'delete','--force',app],{stdio:'ignore',timeout:10000});
      return spawnSync('runc',[...state,'state',app],{stdio:'ignore',timeout:10000}).status!==0;
    },
  };
}
