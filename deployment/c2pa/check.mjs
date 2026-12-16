// Public, pinned examples only. Run through build.sh --check inside a loopback-only namespace.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:https';
import path from 'node:path';

const [base, fixtures, executablePath] = process.argv.slice(2);
// The upstream SDK requires HTTPS for a dedicated same-origin worker.
const pem = execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt',
  'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1', '-subj', '/CN=localhost',
  '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', '-', '-out', '-']);
const csp = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob:; style-src 'self' 'unsafe-inline'; worker-src 'self'; img-src 'self' data: blob:; media-src blob:; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'";
const workerCsp = "default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'";
const types = {
  '.json': 'application/json', '.html': 'text/html', '.js': 'application/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.pem': 'text/plain', '.png': 'image/png',
};
const errors = [];
const paths = new Set();
const server = createServer({ key: pem, cert: pem }, (req, res) => {
  const { pathname, search } = new URL(req.url, 'https://127.0.0.1');
  const start = pathname === '/credentials/';
  const file = start ? 'index.html' : pathname.slice('/credentials/'.length);
  if (!pathname.startsWith('/credentials/') || !/^[a-zA-Z0-9_./-]+$/.test(file)
      || file.includes('..') || req.method !== 'GET' || (!start && search)
      || !types[path.extname(file)] || !fs.existsSync(path.join(base, file))) {
    errors.push('Unexpected request');
    res.writeHead(404).end();
    return;
  }
  paths.add(file);
  res.writeHead(200, {
    'Content-Security-Policy': file === 'c2pa-worker.js' ? workerCsp : csp,
    'X-Content-Type-Options': 'nosniff',
    'Content-Type': types[path.extname(file)],
  });
  res.end(fs.readFileSync(path.join(base, file)));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'https://127.0.0.1:' + server.address().port;
const examples = [
  ['CAICAI.jpg', 'en', ['C2PA Test Signing Cert', 'Unrecognized', 'Ingredients']],
  ['unsigned.png', 'es', ['No hay ninguna Content Credential para este archivo']],
  ['firefly-labradoodle.jpg', 'en', ['Adobe Firefly', 'Legacy trust']],
  ['CAICAI.png', 'es', ['C2PA Test Signing Cert', 'No reconocido', 'Ingredientes']],
  ['LR_PS_expc_CAI.jpg', 'es', ['Solo se leen las integradas']],
  ['tampered.jpg', 'en', ['This file may have been tampered with', 'Invalid']],
];

let browser;
try {
  browser = await chromium.launch({ executablePath, args: ['--disable-dev-shm-usage'] });
  const context = await browser.newContext({ serviceWorkers: 'block', ignoreHTTPSErrors: true });
  await context.route('**/*', route => {
    const req = route.request();
    if (req.url().startsWith('blob:') || (req.url().startsWith(origin + '/credentials/')
        && req.method() === 'GET' && !req.postDataBuffer())) return route.continue();
    errors.push('Network attempt rejected');
    return route.abort();
  });
  context.on('requestfailed', () => errors.push('Request failure'));
  for (const [name, lang, expected] of examples) {
    const page = await context.newPage();
    page.on('pageerror', () => errors.push('Page error'));
    page.on('console', m => {
      if (m.type() === 'error') errors.push('Browser console error');
    });
    page.setDefaultTimeout(7500);
    await page.goto(origin + '/credentials/?lang=' + lang + '&source=https%3A%2F%2Fexample.invalid%2F');
    const input = page.locator('input[type=file]');
    await input.waitFor({ state: 'attached' });
    assert.ok((await page.locator('body').innerText()).includes(lang === 'es'
      ? 'Revisá las credenciales de contenido' : 'Inspect Content Credentials'));
    const source = name === 'unsigned.png' ? path.join(base, 'favicon.png')
      : path.join(fixtures, name === 'tampered.jpg' ? 'CAICAI.jpg' : name);
    const buffer = fs.readFileSync(source);
    if (name === 'tampered.jpg') buffer[buffer.length - 100] ^= 1;
    await input.setInputFiles({ name, buffer, mimeType: name.endsWith('png') ? 'image/png' : 'image/jpeg' });
    await page.waitForFunction(texts => texts.every(t => document.body.innerText.includes(t)), expected);
    assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
    await page.close();
  }
  for (const required of ['c2pa-worker.js', 'c2pa.wasm', 'trust/anchors.pem',
    'trust/allowed.pem', 'trust/C2PA-TRUST-LIST.pem', 'trust/C2PA-TSA-TRUST-LIST.pem']) {
    assert.ok(paths.has(required), required);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ cases: examples.length, localGetOnly: true, chromium: browser.version() }));
} finally {
  await browser?.close();
  server.close();
}
