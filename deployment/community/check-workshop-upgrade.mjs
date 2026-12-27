// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Serve *only* disposable public asset trees in a loopback-only network namespace.
import assert from 'node:assert/strict';
import { networkInterfaces } from 'node:os';
import { createServer } from 'node:http';
import { readFileSync, realpathSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '../../portal/node_modules/playwright-core/index.mjs';

assert(Object.values(networkInterfaces()).flat().every(n => n.internal), 'Run with loopback only');
const [app, previous, candidate] = process.argv.slice(2);
assert(['photo','qr'].includes(app) && previous && candidate, 'Usage: photo|qr previous-public-root candidate-public-root');
const qr = app === 'qr';
const types = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml'};
let root = realpathSync(previous);
let interrupt = false;
let blocked = 0;
const server = createServer((req, res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  if (interrupt && path === (qr ? '/js/utilibre-offline.js' : '/scripts/openImage.js')) {
    blocked++;
    res.writeHead(503).end();
    return;
  }
  try {
    const file = realpathSync(resolve(root, path === '/' ? 'index.html' : '.' + path));
    assert(file.startsWith(root + sep));
    const data = readFileSync(file);
    res.writeHead(200, {'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({args:['--disable-dev-shm-usage']});
try {
  await new Promise(r => server.listen(0,'127.0.0.1',r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const context = await browser.newContext();
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const url = origin + (qr ? '/?lang=es' : '/');
  await page.goto(url,{waitUntil:'networkidle'});
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const old = await page.evaluate(async () => {
    localStorage.setItem('test-preference','keep');
    const before = await caches.keys();
    await (await caches.open('other-app')).put('/elsewhere',new Response('unrelated'));
    return before;
  });
  assert(old.some(k => k.endsWith(qr ? '-p6' : '-p1c')));
  root = realpathSync(candidate);
  const update = () => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const before = reg.active;
    await reg.update();
    const worker = reg.installing || reg.waiting || (reg.active !== before && reg.active);
    if (!worker) return 'no update';
    return new Promise(resolve => {
      const done = () => { if (['redundant','installed','activating','activated'].includes(worker.state)) resolve(worker.state); };
      worker.addEventListener('statechange',done);
      done();
      setTimeout(() => resolve('timeout'),6000);
    });
  });
  interrupt = true;
  const state = await update();
  assert(blocked > 0);
  assert.equal(state,'redundant','An incomplete install must fail');
  await context.setOffline(true);
  const offline = await context.newPage();
  await offline.goto(url);
  await offline.locator(qr ? '#generateBtn' : '#file-input').waitFor({state:'attached'});
  await offline.close();
  await context.setOffline(false);
  interrupt = false;
  await update().catch(err => { if (!qr || !err.message.includes('context was destroyed')) throw err; });
  await page.waitForFunction(async keys => !(await caches.keys()).some(k => keys.includes(k)),old);
  await page.waitForTimeout(1600);
  await page.reload({waitUntil:'networkidle'});
  await page.evaluate(() => fetch('/index.html?private=fictional').then(r=>r.text()));
  await page.waitForTimeout(300);
  const stored = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls = (await Promise.all(names.map(async n => (await (await caches.open(n)).keys()).map(q => q.url)))).flat();
    return {names, query:urls.some(u => u.includes('fictional'))};
  });
  assert.equal(stored.query,false);
  assert(stored.names.includes('other-app'));
  assert(stored.names.some(k => k.endsWith(qr ? '-p7' : '-p1d')));
  await context.setOffline(true);
  const fresh = await context.newPage();
  await fresh.goto(url);
  await fresh.locator(qr ? '#generateBtn' : 'button#saveButton').waitFor({state:'attached'});
  if (qr) {
    await fresh.locator('[data-type=text]').click();
    await fresh.locator('#qrForm textarea').fill('Prueba');
    await fresh.locator('#generateBtn').click();
    await fresh.waitForFunction(() => document.querySelector('.qr-image')?.naturalWidth > 0);
    assert(await fresh.evaluate(() => window.pwa.clearCache()));
    assert.deepEqual(await fresh.evaluate(() => caches.keys()),['other-app']);
  }
  assert.equal(await fresh.evaluate(() => localStorage.getItem('test-preference')),'keep');
  console.log(app,'passed interrupted install, recovery, upgrade, scoped storage and offline reopen');
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
