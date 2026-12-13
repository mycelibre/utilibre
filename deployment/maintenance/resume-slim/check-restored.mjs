import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import fs from 'node:fs/promises';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [reportDir, baseline, candidate, repo, postgres, subnet] = process.argv.slice(2);
assert(reportDir && baseline && candidate && repo && postgres && subnet);
const { chromium } = await import(pathToFileURL(path.join(repo, 'portal/node_modules/playwright-core/index.mjs')));
const suffix = randomBytes(5).toString('hex');
const network = 'resume-slim-review-' + suffix;
const db = network + '-db';
const app = network + '-app';
const composeFile = path.join(reportDir, 'compose.json');
const tracing = process.env.RESUME_FIXTURE_FETCH_TRACE === '1';
const nativeBundle = process.env.RESUME_FIXTURE_OCI_BUNDLE;
const stagedManifest = process.env.RESUME_FIXTURE_OCI_MANIFEST;
const baselineFixture = process.env.RESUME_BASELINE_FIXTURE;
const rotateSyntheticKey = Boolean(baselineFixture && process.env.RESUME_FIXTURE_ROTATE_SYNTHETIC_KEY === '1');
const docker = (...args) => execFileSync('docker', args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000, encoding: 'utf8' }).trim();
const compose = (...args) => docker('compose', '-p', network, '-f', composeFile, ...args);
const Pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const token = () => randomBytes(24).toString('hex');
const secret = (baselineFixture && !rotateSyntheticKey)
  ? (await fs.readFile(path.join(baselineFixture, 'synthetic-auth-key'), 'utf8')).trim() : token();
const password = token(), client = 'resume-isolated-fixture', clientSecret = token();
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256', use: 'sig' };
const users = ['a', 'b'].map(label => ({ sub: `fixture-${label}`, name: `Fictional Fixture ${label}`,
  email: `fixture-${label}@example.invalid`, preferred_username: `fixture${label}`, email_verified: true }));
const codes = new Map(), tokens = new Map();
const allowed = new Set();
const unexpected = new Set();
const stages = [];
const issuerHost = 'issuer.resume-fixture.test';
const fontsHost = 'fonts.gstatic.com';
const fontDirectory = process.env.RESUME_FIXTURE_FONTS;
assert(fontDirectory, 'Supply the fixture’s pinned font directory');
const fontPins = JSON.parse(await fs.readFile(path.join(fontDirectory, 'pins.json')));
const fontFiles = new Map();
for (const font of fontPins) {
  const url = new URL(font.url);
  assert.equal(url.origin, `https://${fontsHost}`);
  const data = await fs.readFile(path.join(fontDirectory, path.basename(font.filename)));
  assert.equal(createHash('sha256').update(data).digest('hex'), font.sha256);
  fontFiles.set(url.pathname, data);
}
let step = 'setup', issuer, origin, browser, oidc, relay, gateway, native;
const issuerRequests = {};
const fontMisses = new Set();
let user = users[0], codeExchanges = 0, servedDiscovery = 0;

async function wait(label, test, attempts = 120) {
  for (let n = 0; n < attempts; n++) {
    try { if (await test()) return; } catch { /* Wait for ordinary startup. */ }
    await Pause(500);
  }
  throw Error(`${label} did not become ready`);
}
function closeRelay() {
  relay?.kill();
  relay = undefined;
}
const sql = (...args) => docker('exec', db, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'review', '-d', 'review', ...args);
function stopNative() {
  if (!native) return;
  const command = ['--root', path.join(reportDir, 'runc-state')];
  spawnSync('runc', [...command, 'kill', app, 'TERM'], { stdio: 'ignore', timeout: 10000 });
  spawnSync('runc', [...command, 'delete', '--force', app], { stdio: 'ignore', timeout: 10000 });
  native = undefined;
}
function stop() { closeRelay(); stopNative(); compose('down', '--remove-orphans', '--timeout', '15'); }

async function nativeStart(settings, anchor) {
  const spec = JSON.parse(await fs.readFile(path.join(nativeBundle, 'config.json')));
  assert.equal(spec.process.args[0], 'docker-entrypoint.sh');
  assert.equal(spec.process.cwd, '/app');
  assert.equal(spec.process.user.uid, 1000);
  assert.equal(spec.process.user.gid, 1000);
  spec.root.path = path.join(nativeBundle, 'rootfs');
  spec.root.readonly = true;
  spec.process.args = [spec.process.args[0], ...settings.command];
  const environment = new Map(spec.process.env.map(item => [item.slice(0, item.indexOf('=')), item]));
  for (const [key, value] of Object.entries(settings.environment)) environment.set(key, `${key}=${value}`);
  spec.process.env = [...environment.values()];
  spec.process.terminal = false;
  spec.process.noNewPrivileges = true;
  for (const set of Object.keys(spec.process.capabilities)) spec.process.capabilities[set] = [];
  spec.linux.namespaces.find(ns => ns.type === 'network').path = `/proc/${anchor.State.Pid}/ns/net`;
  spec.linux.cgroupsPath = 'utilibre-resume-review-' + suffix;
  spec.linux.resources = { ...spec.linux.resources, memory: { limit: 768 * 1024**2 }, pids: { limit: 128 } };
  const bind = (source, destination, writable = false) => ({
    destination, type: 'bind', source, options: ['rbind', 'nosuid', 'nodev', writable ? 'rw' : 'ro'],
  });
  const mounts = settings.volumes.map(item => {
    const [source, destination, option] = item.split(':');
    return bind(source, destination, option !== 'ro');
  });
  mounts.push(bind(anchor.HostsPath, '/etc/hosts'), bind(anchor.ResolvConfPath, '/etc/resolv.conf'));
  mounts.push({ destination: '/tmp', type: 'tmpfs', source: 'tmpfs',
    options: ['rw', 'nosuid', 'nodev', 'noexec', 'size=64m', 'mode=1777'] });
  spec.mounts = [...spec.mounts.filter(m => !mounts.some(n => n.destination === m.destination)), ...mounts];
  const directory = path.join(reportDir, 'runc-bundle');
  await fs.mkdir(directory, { mode: 0o700 });
  await fs.writeFile(path.join(directory, 'config.json'), JSON.stringify(spec), { mode: 0o600 });
  const log = await fs.open(path.join(reportDir, 'runc.log'), 'w', 0o600);
  try {
    native = spawn('runc', ['--root', path.join(reportDir, 'runc-state'), 'run',
      '--bundle', directory, '--pid-file', path.join(reportDir, 'runc.pid'), app], { stdio: ['ignore', log.fd, log.fd] });
  } finally { await log.close(); }
}

async function start(image, storage, snapshot) {
  const nativeCandidate = nativeBundle && image === stagedManifest;
  await fs.mkdir(storage, { recursive: true, mode: 0o750 });
  await fs.chown(storage, 1000, 1000);
  const manifest = {services: {
    postgres: { image: postgres, container_name: db, tmpfs: ['/var/lib/postgresql/data:rw,size=384m'],
      environment: { PGDATA: '/var/lib/postgresql/data', POSTGRES_USER: 'review', POSTGRES_DB: 'review', POSTGRES_PASSWORD: password },
      networks: ['fixture'], mem_limit: '256m' },
    resume: { image, container_name: app, user: '1000:1000', read_only: true, cap_drop: ['ALL'],
      security_opt: ['no-new-privileges:true'], command: ['node', '/usr/local/bin/utilibre-resume-start.mjs'],
      extra_hosts: [`${issuerHost}:${gateway}`, `${fontsHost}:${gateway}`],
      environment: { NODE_ENV: 'production', APP_URL: origin, DATABASE_URL: `postgresql://review:${password}@postgres:5432/review`,
        AUTH_SECRET: secret, STORAGE_BACKEND: 'local', LOCAL_STORAGE_PATH: '/app/data',
        OAUTH_PROVIDER_NAME: 'Fixture Identity', OAUTH_CLIENT_ID: client, OAUTH_CLIENT_SECRET: clientSecret,
        OAUTH_DISCOVERY_URL: issuer + '/.well-known/openid-configuration',
        ...(process.env.RESUME_FIXTURE_DISCOVERY_ONLY === '1' ? {} : { OAUTH_AUTHORIZATION_URL: issuer + '/authorize',
          OAUTH_TOKEN_URL: issuer + '/token', OAUTH_USER_INFO_URL: issuer + '/userinfo' }),
        NODE_EXTRA_CA_CERTS: '/fixture/issuer.crt',
        ...(tracing ? { NODE_OPTIONS: '--import=/fixture/trace.mjs' } : {}),
        FLAG_DISABLE_SIGNUPS: 'false', FLAG_DISABLE_EMAIL_AUTH: 'true', FLAG_DISABLE_API_RATE_LIMIT: 'false',
        FLAG_ALLOW_UNSAFE_OAUTH_REDIRECT_URI: 'false', FLAG_ALLOW_UNSAFE_AI_BASE_URL: 'false' },
      volumes: [`${storage}:/app/data`, `${repo}/deployment/expanded/resume-start.mjs:/usr/local/bin/utilibre-resume-start.mjs:ro`,
        `${reportDir}/issuer.crt:/fixture/issuer.crt:ro`,
        ...(tracing ? [`${reportDir}/trace.mjs:/fixture/trace.mjs:ro`] : [])],
      tmpfs: ['/tmp:rw,nosuid,nodev,noexec,size=64m,mode=1777'], networks: ['fixture'], mem_limit: '768m' },
  }, networks: {fixture: {external: true, name: network}}};
  await fs.writeFile(composeFile, JSON.stringify(manifest), { mode: 0o600 });
  compose('up', '-d', '--no-build', '--pull', 'never', 'postgres');
  await wait('PostgreSQL', () => sql('-At', '-c', 'SELECT 1') === '1');
  if (snapshot) {
    await fs.cp(snapshot.files, storage, { recursive: true, preserveTimestamps: true });
    execFileSync('chown', ['-R', '1000:1000', storage]);
    execFileSync('docker', ['exec', '-i', db, 'pg_restore', '--exit-on-error', '--no-owner', '-U', 'review', '-d', 'review'],
      { input: await fs.readFile(snapshot.dump), stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000 });
    if (rotateSyntheticKey && !snapshot.keyMatches) sql('-c', 'DELETE FROM jwks');
  }
  const priorDiscovery = servedDiscovery;
  const settings = manifest.services.resume;
  if (nativeCandidate) {
    manifest.services.resume = { image: baseline, container_name: app, networks: ['fixture'],
      entrypoint: ['node'], command: ['-e', 'setInterval(() => {}, 60000)'],
      extra_hosts: settings.extra_hosts, mem_limit: '96m', read_only: true,
      cap_drop: ['ALL'], security_opt: ['no-new-privileges:true'], healthcheck: { disable: true } };
    await fs.writeFile(composeFile, JSON.stringify(manifest), { mode: 0o600 });
  }
  compose('up', '-d', '--no-deps', '--no-build', '--pull', 'never', 'resume');
  if (nativeCandidate) await nativeStart(settings, JSON.parse(docker('inspect', app))[0]);
  const ip = docker('inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', app);
  relay = spawn('socat', [`TCP-LISTEN:${new URL(origin).port},bind=127.0.0.1,reuseaddr,fork`, `TCP:${ip}:3000`], { stdio: 'ignore' });
  await wait('Resume HTTP and migrated schema', async () => (await fetch(origin + '/api/health')).ok &&
    sql('-At', '-c', `SELECT to_regclass('public."user"') IS NOT NULL`) === 't');
  if (nativeCandidate) {
    const pid = Number(await fs.readFile(path.join(reportDir, 'runc.pid'), 'utf8'));
    const status = await fs.readFile(`/proc/${pid}/status`, 'utf8');
    assert.match(status, /^Uid:\s+1000\s+1000\s+1000\s+1000$/m);
    assert.match(status, /^CapEff:\s+0+$/m);
    assert.match(status, /^NoNewPrivs:\s+1$/m);
    assert(servedDiscovery >= priorDiscovery + 2);
    const observed = execFileSync('runc', ['--root', path.join(reportDir, 'runc-state'), 'exec', '--user', '1000:1000',
      app, 'node', '-e', `const assert=require('node:assert/strict');
const root='/app/node_modules/.pnpm/cross-spawn@7.1.1/node_modules/cross-spawn';
assert.equal(require(root+'/package.json').version,'7.1.1');
const child=require(root).sync(process.execPath,['-p','41+1'],{encoding:'utf8'});
assert.equal(child.stdout.trim(),'42');
console.log(JSON.stringify({ node:process.version, openssl:process.versions.openssl, crossSpawn:'7.1.1', ordinarySubprocess:true }));`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 });
    await fs.writeFile(path.join(reportDir, 'native-tools.json'), observed);
    return stagedManifest;
  }
  const started = JSON.parse(docker('inspect', app))[0];
  assert.equal(started.Image, docker('image', 'inspect', '-f', '{{.Id}}', image));
  assert.deepEqual(started.Config.Entrypoint, ['docker-entrypoint.sh']);
  assert.deepEqual(started.Config.Cmd, ['node', '/usr/local/bin/utilibre-resume-start.mjs']);
  assert.equal(started.HostConfig.ReadonlyRootfs, true);
  assert(started.Mounts.some(m => m.Destination === '/app/data' && m.RW));
  assert(started.Mounts.some(m => m.Destination === '/usr/local/bin/utilibre-resume-start.mjs' && !m.RW));
  assert(servedDiscovery >= priorDiscovery + 2);
  return started.Image;
}

async function account(person) {
  user = person;
  const before = codeExchanges;
  const context = await browser.newContext({ baseURL: origin, ignoreHTTPSErrors: true,
    serviceWorkers: 'block', acceptDownloads: true });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (['http:', 'https:'].includes(url.protocol) && !allowed.has(url.origin)) {
      unexpected.add(url.origin);
      await route.abort();
    } else await route.continue();
  });
  const page = await context.newPage();
  const navigation = [];
  page.on('response', async r => {
    const url = new URL(r.url());
    if (r.request().isNavigationRequest() || url.pathname.startsWith('/api/auth/'))
      navigation.push({ origin: url.origin, path: url.pathname, status: r.status(), ...(r.status() >= 400 && url.pathname.startsWith('/api/auth/') ? { error: await r.json().then(d => d.code || d.message).catch(() => undefined) } : {}) });
  });
  page.on('requestfailed', r => {
    if (r.isNavigationRequest()) navigation.push({ path: new URL(r.url()).pathname, failure: r.failure()?.errorText });
  });
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        await page.goto('/auth/login?callbackURL=%2Fdashboard', { waitUntil: 'domcontentloaded' });
        const signIn = page.getByRole('button', { name: 'Fixture Identity', exact: true });
        try { await signIn.waitFor({ timeout: 18000 }); }
        catch { await page.reload({ waitUntil: 'domcontentloaded' }); await signIn.waitFor({ timeout: 35000 }); }
        await signIn.click();
        await page.waitForURL(url => url.pathname === '/dashboard', { timeout: 25000, waitUntil: 'domcontentloaded' });
        break;
      } catch (error) {
        if (attempt === 2 || !String(error).includes('ERR_NETWORK_CHANGED')) throw error;
        await context.clearCookies();
        await Pause(1000);
      }
    }
  } catch (error) {
    await fs.writeFile(path.join(reportDir, 'login-diagnostic.json'), JSON.stringify({ navigation,
      path: new URL(page.url()).pathname, body: (await page.locator('body').innerText()).slice(0, 500),
      unexpected: [...unexpected], codeExchanges, servedDiscovery, issuerRequests }, null, 2));
    throw error;
  }
  assert(codeExchanges > before);
  const response = await context.request.get('/api/auth/get-session');
  assert(response.ok());
  const session = await response.json();
  assert.equal(session.user.email, person.email);
  await page.close();
  return { context, api: context.request, username: session.user.username };
}

async function equivalentData(a, b, state) {
  const original = await a.api.get('/api/openapi/resumes/' + state.originalId);
  assert.equal(original.status(), 200);
  assert.equal((await original.json()).data.basics.name, 'Fictional Slim Reviewer');
  const imported = await b.api.get('/api/openapi/resumes/' + state.importedId);
  assert.equal(imported.status(), 200);
  assert.equal((await imported.json()).data.basics.name, 'Fictional Slim Edited');
  const stored = await a.api.get(state.uploaded.url);
  assert.equal(stored.status(), 200);
  assert.equal(createHash('sha256').update(await stored.body()).digest('hex'), state.uploadHash);
  const pdf = await a.api.get(`/api/resumes/${a.username}/${state.slug}/pdf`, { timeout: 60000 });
  assert.equal(pdf.status(), 200, pdf.ok() ? undefined : (await pdf.text()).slice(0, 120));
  assert.match(pdf.headers()['content-type'], /^application\/pdf/);
  const bytes = await pdf.body();
  assert(bytes.length > 1000 && bytes.subarray(0, 5).toString() === '%PDF-');
  const text = execFileSync('python3', ['-c', `import io,sys; from pypdf import PdfReader; print(' '.join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages))`], { input: bytes, encoding: 'utf8' });
  assert.match(text, /Fictional Slim Reviewer/);
  const reopened = await b.context.newPage();
  await reopened.goto('/builder/' + state.importedId);
  const name = reopened.getByText('Fictional Slim Edited', { exact: true }).first();
  try { await name.waitFor({ timeout: 12000 }); }
  catch { await reopened.reload(); await name.waitFor({ timeout: 25000 }); }
  await reopened.close();
}

async function seed(a, b, label) {
  const resumeName = 'Fictional slim workflow ' + label;
  const create = await a.api.post('/api/openapi/resumes', { data: { name: resumeName, tags: ['isolated'], withSampleData: false } });
  assert.equal(create.status(), 200);
  const originalId = await create.json();
  const original = await (await a.api.get('/api/openapi/resumes/' + originalId)).json();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGNQKdlKU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULAOE2NEy/vv4wAAAAAElFTkSuQmCC', 'base64');
  const upload = await a.api.post('/api/openapi/files', { multipart: { file: { name: 'fixture.png', mimeType: 'image/png', buffer: png } } });
  assert.equal(upload.status(), 200, upload.ok() ? undefined : (await upload.text()).slice(0, 120));
  const uploaded = await upload.json();
  assert.equal(uploaded.contentType, 'image/jpeg');
  const fetched = await a.api.get(uploaded.url);
  assert.equal(fetched.status(), 200);
  const uploadHash = createHash('sha256').update(await fetched.body()).digest('hex');
  original.data.basics.name = 'Fictional Slim Reviewer';
  original.data.basics.headline = 'Runtime review';
  original.data.picture.url = uploaded.url;
  original.data.picture.hidden = true;
  const slug = `review-${label}-${suffix}`;
  const updated = await a.api.patch(`/api/openapi/resumes/${originalId}/metadata`, {
    data: { isPublic: true, showDownloadButtons: true, slug, data: original.data },
  });
  assert.equal(updated.status(), 200);
  const page = await a.context.newPage();
  await page.goto('/dashboard/settings/account');
  const accountDownload = page.waitForEvent('download', { timeout: 60000 });
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: /export|confirm|continue/i });
  if (await confirm.isVisible()) await confirm.click();
  const zipPath = path.join(reportDir, `fictional-account-${label}.zip`);
  await (await accountDownload).saveAs(zipPath);
  await page.close();
  const resumePath = path.join(reportDir, `fictional-resume-${label}.json`);
  execFileSync('python3', ['-c', `import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; rows=[json.loads(z.read(n)) for n in z.namelist() if n.startswith('resumes/')]; r=next(r for r in rows if r.get('slug')==sys.argv[3]); assert r['data']['basics']['name']=='Fictional Slim Reviewer'; open(sys.argv[2],'w').write(json.dumps(r))`, zipPath, resumePath, slug]);
  const target = await b.context.newPage();
  await target.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  if (label === 'candidate') {
    const createDocument = target.getByRole('button', { name: 'New', exact: true }).filter({ visible: true }).first();
    try { await createDocument.waitFor({ timeout: 18000 }); }
    catch { await target.reload({ waitUntil: 'domcontentloaded' }); await createDocument.waitFor({ timeout: 35000 }); }
    await createDocument.click();
    await target.getByRole('button', { name: /^Import a resume/ }).click();
  } else {
    const choose = target.getByRole('button', { name: 'Choose a file', exact: true });
    try { await choose.waitFor({ timeout: 18000 }); }
    catch { await target.reload({ waitUntil: 'domcontentloaded' }); await choose.waitFor({ timeout: 35000 }); }
    await choose.click();
  }
  const picker = target.getByLabel('Choose a file to import', { exact: true });
  await picker.setInputFiles(zipPath);
  await target.getByText('Extract this account archive, then import a JSON file from its resumes or letters folder.', { exact: true }).waitFor();
  await picker.setInputFiles(resumePath);
  await target.getByRole('button', { name: 'Open in editor', exact: true }).click();
  await target.waitForURL(/\/builder\//);
  const importedId = new URL(target.url()).pathname.split('/').at(-1);
  assert.notEqual(importedId, originalId);
  const imported = await (await b.api.get('/api/openapi/resumes/' + importedId)).json();
  assert.deepEqual(imported.data.metadata, original.data.metadata);
  assert.equal(imported.isPublic, false);
  imported.data.basics.name = 'Fictional Slim Edited';
  assert.equal((await b.api.patch(`/api/openapi/resumes/${importedId}/metadata`, { data: { data: imported.data } })).status(), 200);
  await target.close();
  return { originalId, importedId, slug, uploaded, uploadHash };
}

try {
  await fs.mkdir(reportDir, { recursive: true, mode: 0o700 });
  if (tracing) await fs.writeFile(path.join(reportDir, 'trace.mjs'), `const original=globalThis.fetch; globalThis.fetch=async (input,init)=>{
    const u=new URL(typeof input==='string'? input : input.url ?? input);
    try {const response=await original(input,init); console.error('fixture fetch',u.hostname,u.pathname,response.status);return response;}
    catch(e){console.error('fixture fetch error',u.hostname,u.pathname,e.cause?.code,e.cause?.message,e.message);throw e;}
  };`);
  docker('network', 'create', '--internal', '--subnet', subnet, network);
  const bridge = JSON.parse(docker('network', 'inspect', network))[0];
  assert(bridge.Internal);
  gateway = bridge.IPAM.Config[0].Gateway;
  let fixturePort = 0;
  if (baselineFixture) {
    const sample = JSON.parse(await fs.readFile(path.join(baselineFixture, 'fictional-resume-baseline.json')));
    const recorded = new URL(sample.data.picture.url);
    assert.equal(recorded.protocol, 'http:');
    assert.equal(recorded.hostname, '127.0.0.1');
    fixturePort = Number(recorded.port);
    assert(fixturePort > 1024 && fixturePort < 65536);
  }
  const reserved = net.createServer();
  await new Promise((resolve, reject) => {
    reserved.once('error', reject);
    reserved.listen(fixturePort, '127.0.0.1', resolve);
  });
  origin = `http://127.0.0.1:${reserved.address().port}`;
  await new Promise(resolve => reserved.close(resolve));
  const cert = path.join(reportDir, 'issuer.crt'), key = path.join(reportDir, 'issuer.key');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=Resume temporary fixture', '-addext', `subjectAltName=DNS:${issuerHost},DNS:${fontsHost}`,
    '-keyout', key, '-out', cert], { stdio: 'ignore' });
  oidc = https.createServer({ cert: await fs.readFile(cert), key: await fs.readFile(key) }, async (request, response) => {
    try {
      response.setHeader('Connection', 'close');
      const url = new URL(request.url, issuer);
      if (url.pathname.startsWith('/s/')) {
        const font = fontFiles.get(url.pathname);
        if (!font) {
          fontMisses.add(url.pathname);
          response.writeHead(404);
          response.end();
          return;
        }
        issuerRequests.fonts = (issuerRequests.fonts || 0) + 1;
        response.writeHead(200, { 'Content-Type': 'font/ttf', 'Access-Control-Allow-Origin': origin });
        response.end(font);
        return;
      }
      issuerRequests[url.pathname] = (issuerRequests[url.pathname] || 0) + 1;
      let json;
      if (url.pathname === '/.well-known/openid-configuration') {
        servedDiscovery++;
        json = { issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/userinfo`, jwks_uri: `${issuer}/jwks`, response_types_supported: ['code'],
          scopes_supported: ['openid', 'email', 'profile'], subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'], token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'] };
      } else if (url.pathname === '/jwks') json = { keys: [jwk] };
      else if (url.pathname === '/authorize') {
        assert.equal(url.searchParams.get('client_id'), client);
        assert.equal(url.searchParams.get('response_type'), 'code');
        const callback = new URL(url.searchParams.get('redirect_uri'));
        assert.equal(callback.href, origin + '/api/auth/callback/custom');
        const code = token();
        codes.set(code, { user, challenge: url.searchParams.get('code_challenge'), nonce: url.searchParams.get('nonce') });
        callback.searchParams.set('code', code);
        callback.searchParams.set('state', url.searchParams.get('state'));
        response.writeHead(302, { Location: callback.href });
        response.end();
        return;
      } else if (url.pathname === '/token') {
        let form = '';
        for await (const chunk of request) form += chunk;
        const params = new URLSearchParams(form);
        const code = params.get('code');
        const pending = codes.get(code);
        assert(pending);
        codes.delete(code);
        assert.equal(params.get('redirect_uri'), origin + '/api/auth/callback/custom');
        const auth = 'Basic ' + Buffer.from(`${client}:${clientSecret}`).toString('base64');
        assert(request.headers.authorization === auth || (params.get('client_id') === client && params.get('client_secret') === clientSecret));
        if (pending.challenge) assert.equal(createHash('sha256').update(params.get('code_verifier')).digest('base64url'), pending.challenge);
        const access = token();
        tokens.set(access, pending.user);
        const now = Math.floor(Date.now() / 1000);
        const to64 = data => Buffer.from(JSON.stringify(data)).toString('base64url');
        const body = to64({ alg: 'RS256', kid: 'fixture' }) + '.' + to64({ ...pending.user, iss: issuer, aud: client,
          iat: now, exp: now + 240, ...(pending.nonce ? {nonce: pending.nonce} : {}) });
        json = { access_token: access, token_type: 'Bearer', expires_in: 240,
          id_token: body + '.' + sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url') };
        codeExchanges++;
      } else if (url.pathname === '/userinfo') {
        json = tokens.get(request.headers.authorization?.replace(/^Bearer /, ''));
        assert(json);
      } else {
        response.writeHead(404);
        response.end();
        return;
      }
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(json));
    } catch (error) {
      const evidence = { route: (request.url || '').split('?')[0], reason: error.code ?? error.name };
      await fs.appendFile(path.join(reportDir, 'issuer-errors.log'), JSON.stringify(evidence) + '\n', { mode: 0o600 });
      response.writeHead(400);
      response.end();
    }
  });
  await new Promise((resolve, reject) => {
    oidc.once('error', reject);
    oidc.listen(443, gateway, resolve);
  });
  issuer = `https://${issuerHost}`;
  allowed.add(issuer);
  allowed.add(`https://${fontsHost}`);
  allowed.add(origin);
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', `--host-resolver-rules=MAP ${issuerHost} ${gateway},MAP ${fontsHost} ${gateway}`] });

  step = 'baseline';
  const reuse = baselineFixture;
  const snapshotDirectory = reuse ?? reportDir;
  const snapshot = { dump: path.join(snapshotDirectory, 'synthetic.dump'), files: path.join(snapshotDirectory, 'baseline-storage') };
  let state;
  if (reuse) {
    const receipt = JSON.parse(await fs.readFile(path.join(reuse, 'result.json')));
    const baselineStage = receipt.stages[0];
    assert(receipt.passed && receipt.syntheticOnly && receipt.serverPdfTextVerified);
    assert.equal(baselineStage.image, docker('image', 'inspect', '-f', '{{.Id}}', baseline));
    assert.equal(createHash('sha256').update(await fs.readFile(snapshot.dump)).digest('hex'), baselineStage.databaseSha256);
    const sample = JSON.parse(await fs.readFile(path.join(reuse, 'fictional-resume-baseline.json')));
    const stored = new URL(sample.data.picture.url).pathname;
    assert.match(stored, /^\/api\/uploads\/[0-9a-f-]+\/pictures\/[0-9a-f-]+\.jpeg$/);
    state = { originalId: sample.id, slug: sample.slug, uploaded: { url: stored },
      uploadHash: createHash('sha256').update(await fs.readFile(path.join(snapshot.files, stored.slice('/api/'.length)))).digest('hex') };
    stages.push({ ...baselineStage, reusedFixture: reuse });
  } else {
    const old = await start(baseline, snapshot.files);
    const a = await account(users[0]), b = await account(users[1]);
    state = await seed(a, b, 'baseline');
    await equivalentData(a, b, state);
    await a.context.close();
    await b.context.close();
    const dump = execFileSync('docker', ['exec', db, 'pg_dump', '-Fc', '--no-owner', '-U', 'review', '-d', 'review'], { timeout: 60000 });
    await fs.writeFile(snapshot.dump, dump, { mode: 0o600 });
    await fs.writeFile(path.join(reportDir, 'synthetic-auth-key'), secret + '\n', { mode: 0o600 });
    stages.push({ name: 'baseline', image: old, databaseSha256: createHash('sha256').update(dump).digest('hex') });
    stop();
  }

  if (candidate !== 'baseline-only') {
    let updatedState, updatedSnapshot;
    for (const [phase, image] of [['candidate', candidate], ['rollback', baseline]]) {
      step = phase;
      const storage = path.join(reportDir, phase + '-storage');
      const actual = await start(image, storage, phase === 'rollback' ? updatedSnapshot : snapshot);
      if (!state.importedId) {
        state.importedId = sql('-At', '-c', `SELECT id FROM resume WHERE data->'basics'->>'name'='Fictional Slim Edited'`);
        assert.match(state.importedId, /^[0-9a-f-]{36}$/);
      }
      const a = await account(users[0]);
      const b = await account(users[1]);
      await equivalentData(a, b, state);
      if (phase === 'candidate') {
        updatedState = await seed(a, b, 'candidate');
        await equivalentData(a, b, updatedState);
        const dump = execFileSync('docker', ['exec', db, 'pg_dump', '-Fc', '--no-owner', '-U', 'review', '-d', 'review'], { timeout: 60000 });
        updatedSnapshot = { dump: path.join(reportDir, 'candidate-synthetic.dump'), files: storage, keyMatches: true };
        await fs.writeFile(updatedSnapshot.dump, dump, { mode: 0o600 });
      } else {
        await equivalentData(a, b, updatedState);
      }
      await a.context.close();
      await b.context.close();
      stages.push({ name: phase, image: actual, restoredDatabase: true, restoredStorage: true,
        reopenedCandidateWrites: phase === 'rollback',
        runtime: nativeBundle && actual === stagedManifest ? 'runc from verified OCI with fixture Compose mounts' : 'Docker Compose' });
      await fs.writeFile(path.join(reportDir, `phase-${phase}.json`), JSON.stringify(stages.at(-1), null, 2) + '\n');
      stop();
    }
  }
  assert.deepEqual([...unexpected], []);
  const result = { passed: true, stages, syntheticOnly: true, realEntryPointAndComposeMounts: true,
    tlsDiscovery: servedDiscovery, issuerRoutes: issuerRequests, browserOIDCExchanges: codeExchanges, localImageUpload: true,
    serverPdfTextVerified: true, accountExportAndBrowserImport: true, persistedEditReopened: true,
    syntheticAuthKeyRotatedOnRestore: rotateSyntheticKey, externalRequests: [] };
  await fs.writeFile(path.join(reportDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} catch (error) {
  await fs.writeFile(path.join(reportDir, 'error.log'), `${step}\n${error.stack}\n`, {mode: 0o600});
  for (const name of [app, db]) {
    try {
      const log = spawnSync('docker', ['logs', '--tail', '120', name], { encoding: 'utf8', timeout: 10000 });
      await fs.writeFile(path.join(reportDir, name.slice(network.length + 1) + '.log'), log.stdout + log.stderr, { mode: 0o600 });
    }
    catch { /* The stage may have failed before starting the service. */ }
  }
  await fs.writeFile(path.join(reportDir, 'issuer-requests.json'), JSON.stringify({ issuerRequests, fontMisses: [...fontMisses] }, null, 2));
  console.error(`Resume fixture failed during ${step}. Private diagnostics are in ${reportDir}.`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  oidc?.closeAllConnections();
  oidc?.close();
  closeRelay();
  stopNative();
  try { compose('down', '--remove-orphans', '--timeout', '15'); } catch { /* Partial setup. */ }
  try { docker('network', 'rm', network); } catch { /* Partial setup. */ }
  await fs.rm(path.join(reportDir, 'issuer.key'), { force: true });
  await fs.rm(composeFile, { force: true });
}
