import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { chromium } from '../../../portal/node_modules/playwright-core/index.mjs';
import { launch } from '../wishlist-slim/fixture-runtime.mjs';

const [directory, bundle, manifest, checkCrossSpawn] = process.argv.slice(2);
assert(directory && bundle && /^sha256:[a-f0-9]{64}$/.test(manifest));
await mkdir(directory, {mode:0o700});
const baseline='sha256:a41bbaff36dbc1b2fb46a1066a3f40eac9ac029bf24e3f26187120eb7df3d772';
const postgres='postgres@sha256:18cfe3ef5e6815560c98237d6216d1e5119702fb0f3894c8785dd58b8bbe5d73';
const suffix=randomBytes(5).toString('hex');
const network=`rallly-slim-${suffix}`, app=network+'-app', db=network+'-db';
const restoreApp=network+'-old', restoredDB=network+'-restore-db';
const password=randomBytes(24).toString('hex'), secret=randomBytes(32).toString('hex');
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:120000,maxBuffer:4*1024**2,stdio:['ignore','pipe','pipe']}).trim();
const sql=(db, query)=>execFileSync('docker',['exec','-i',db,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','rallly','-d','rallly'],{input:query,encoding:'utf8',timeout:20000,stdio:['pipe','pipe','pipe']}).trim();
const migrationCount=db=>Number(sql(db,'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;'));
const wait=async(test)=>{for(let i=0;i<140;i++){try{if(await test())return;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Rallly fixture startup timed out');};
const ipOf=name=>docker('inspect',name,'--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}');

async function relayFor(name) {
  const reservation=createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));
  const port=reservation.address().port;await new Promise(r=>reservation.close(r));
  const ip=ipOf(name);assert.match(ip,/^\d+\.\d+\.\d+\.\d+$/);
  return {origin:`http://127.0.0.1:${port}`,
    relay:spawn('socat',[`TCP4-LISTEN:${port},bind=127.0.0.1,reuseaddr,fork`,`TCP4:${ip}:3000`],{stdio:'ignore'})};
}
function startDB(name) {
  docker('run','--pull=never','-d','--name',name,'--network',network,'--memory','256m','--pids-limit','128',
    '--tmpfs','/var/lib/postgresql/data:rw,size=256m','-e','PGDATA=/var/lib/postgresql/data','-e','POSTGRES_USER=rallly','-e','POSTGRES_DB=rallly','-e','POSTGRES_PASSWORD='+password,postgres);
}
function environment(origin, database) {
  return {DATABASE_URL:`postgres://rallly:${password}@${database}:5432/rallly`,SECRET_PASSWORD:secret,
    NEXT_PUBLIC_BASE_URL:origin,NEXT_TELEMETRY_DISABLED:'1',HOSTNAME:'0.0.0.0',
    SUPPORT_EMAIL:'operator@example.invalid',NOREPLY_EMAIL:'no-reply@example.invalid',
    REGISTRATION_ENABLED:'false',EMAIL_LOGIN_ENABLED:'false'};
}
function rollbackEnvironment(origin, database) {
  return Object.entries(environment(origin,database)).flatMap(([k,v])=>['-e',`${k}=${v}`]);
}
let runtime,browser,listener,oldListener;
const title='Fictional Rallly slim runtime check';
const poll='fictional'+suffix;
const report={stagedManifest:manifest,retainedRollbackImage:baseline,syntheticOnly:true};

async function browse(origin, route, heading) {
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const outside=[], errors=[];
  try {
    await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(new URL(r.request().url()).origin);return r.abort();});
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
    const response=await page.goto(origin+route,{waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200);
    await page.getByRole('heading',{name:heading,exact:true}).waitFor();
    assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
}

try {
  assert.equal(docker('image','inspect','--format','{{.Id}}',baseline),baseline);
  docker('network','create','--internal','--subnet','10.253.252.0/28',network);
  startDB(db);await wait(()=>sql(db,'SELECT 1')==='1');
  docker('run','--pull=never','-d','--name',app,'--network',network,'--read-only','--cap-drop','ALL','--entrypoint','node',baseline,'-e','setInterval(()=>{},1000)');
  const anchor=JSON.parse(docker('inspect',app))[0];
  listener=await relayFor(app);
  const start=(phase)=>launch({bundle,anchor,app,role:'rallly',directory:directory+'/'+phase,overrides:environment(listener.origin,db)});
  runtime=await start('fresh');
  await wait(async()=> (await fetch(listener.origin+'/login',{signal:AbortSignal.timeout(1200)})).ok);
  const installed=migrationCount(db);assert(installed>0);
  assert.equal(runtime.command('node','-p','process.version'),'v24.23.0');
  runtime.command('sh','-ec','test ! -e /opt/utilibre-reviewed-npm; ! command -v npm; ! command -v npx; test -f node_modules/prisma/build/index.js');
  assert.match(runtime.command('sort','--version'),/coreutils/i);
  if(checkCrossSpawn==='cross-spawn'){
    const report=runtime.command('node','-e',`
      const assert = require('node:assert/strict');
      const path = require('node:path');
      const next = path.dirname(require.resolve('next/package.json',{paths:['/app/apps/web']}));
      for (const root of ['/app/node_modules/cross-spawn', path.join(next,'dist/compiled/cross-spawn')]) {
        assert.equal(require(path.join(root,'package.json')).version,'7.1.1');
        const sorted = require(root).sync('sort',[],{input:'two\\none\\n',encoding:'utf8'});
        assert.equal(sorted.status,0);
        assert.equal(sorted.stdout,'one\\ntwo\\n');
      }
      process.stdout.write('both vendor copies spawned sort');
    `);
    assert.equal(report,'both vendor copies spawned sort');
  }
  assert(runtime.close());runtime=await start('restart');
  await wait(async()=> (await fetch(listener.origin+'/login',{signal:AbortSignal.timeout(1200)})).ok);
  assert.equal(migrationCount(db),installed);
  sql(db,`BEGIN; INSERT INTO polls(id,title,updated_at,disable_comments,muted) VALUES ('${poll}','${title}',now(),true,true); INSERT INTO options(id,poll_id,start_time) VALUES ('${poll}a','${poll}','2026-12-10 00:00:00'),('${poll}b','${poll}','2026-12-11 00:00:00'); COMMIT;`);
  browser=await chromium.launch();await browse(listener.origin,'/invite/'+poll,title);
  const dump=execFileSync('docker',['exec',db,'pg_dump','-Fc','--no-owner','-U','rallly','-d','rallly'],{timeout:40000,stdio:['ignore','pipe','pipe']});
  startDB(restoredDB);await wait(()=>sql(restoredDB,'SELECT 1')==='1');
  execFileSync('docker',['exec','-i',restoredDB,'pg_restore','--exit-on-error','--no-owner','-U','rallly','-d','rallly'],{input:dump,timeout:60000,stdio:['pipe','pipe','pipe']});
  const reservation=createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));
  const port=reservation.address().port;await new Promise(r=>reservation.close(r));const rollbackOrigin=`http://127.0.0.1:${port}`;
  docker('run','--pull=never','-d','--name',restoreApp,'--network',network,'--memory','768m','--pids-limit','128','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
    '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=64m,mode=1777','--tmpfs','/app/apps/web/.next/cache:rw,nosuid,nodev,noexec,size=64m,uid=1001,gid=1001',...rollbackEnvironment(rollbackOrigin,restoredDB),baseline);
  oldListener=spawn('socat',[`TCP4-LISTEN:${port},bind=127.0.0.1,reuseaddr,fork`,`TCP4:${ipOf(restoreApp)}:3000`],{stdio:'ignore'});
  await wait(async()=> (await fetch(rollbackOrigin+'/login',{signal:AbortSignal.timeout(1200)})).ok);
  assert.equal(migrationCount(restoredDB),installed);await browse(rollbackOrigin,'/invite/'+poll,title);
  Object.assign(report,{passed:true,installedMigrations:installed,restartMigrationsIdempotent:true,fixturePollRendered:true,rollbackReopenedCandidateBackup:true,
    backupSha256:createHash('sha256').update(dump).digest('hex'),originalEntrypoint:true,externalBrowserRequests:[],
    verifiedCrossSpawnCopies:checkCrossSpawn==='cross-spawn'?2:undefined});
  await writeFile(directory+'/result.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log(manifest,'native migrations and backup rollback passed');
} catch(error) {
  await writeFile(directory+'/error.log',String(error.stack),{mode:0o600});
  if(runtime)await writeFile(directory+'/native.log',await readFile(runtime.logs),{mode:0o600});
  throw Error('Rallly fixture failed; diagnostic retained');
} finally {
  await browser?.close();listener?.relay.kill();oldListener?.kill();runtime?.close();
  for(const name of [restoreApp,app,restoredDB,db])try{docker('rm','-f','-v',name);}catch{}
  try{docker('network','rm',network);}catch{}
}
