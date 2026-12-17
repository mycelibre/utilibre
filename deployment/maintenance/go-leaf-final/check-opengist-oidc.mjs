// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Called by check-opengist-oidc.py in a loopback-only worker.
import assert from 'node:assert/strict';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const phase = process.argv[2];
assert.ok(['enroll', 'return'].includes(phase));
assert.deepEqual(Object.keys(networkInterfaces()), ['lo']);
assert.notEqual(process.getuid(), 0);
const url = 'http://127.0.0.1:8080';
const browser = await chromium.launch({executablePath: resolve('kit/browser/chrome-headless-shell')});
const ctx = await browser.newContext({locale: phase === 'enroll' ? 'en-US' : 'es-GT', serviceWorkers: 'block'});
ctx.setDefaultTimeout(9000);
let unexpected = 0, pageErrors = 0, limited = 0;
const logout = [];
const unlink = [];
try {
  await ctx.route('**/*', route => {
    const target = new URL(route.request().url());
    if ([url, 'http://127.0.0.1:8765'].includes(target.origin)) return route.continue();
    unexpected++;
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', () => pageErrors++);
  page.on('response', r => {
    if (r.status() === 429) limited++;
    if (new URL(r.url()).pathname === '/-/logout') logout.push(r.request().method());
    if (new URL(r.url()).pathname === '/oauth/openid-connect/unlink') {
      unlink.push({method: r.request().method(), status: r.status()});
    }
  });
  const login = await page.goto(url + '/-/login');
  assert.equal(login.status(), 200);
  assert.equal(login.headers()['x-robots-tag'], 'noindex, nofollow');
  assert.equal(login.headers()['referrer-policy'], 'no-referrer');
  assert.match(login.headers()['content-security-policy'], /connect-src 'self'/);
  assert.equal(await page.locator('input[type=password]').count(), 0);
  await page.locator('a[href$="/oauth/openid-connect"]').click();
  if (phase === 'enroll') {
    await page.waitForURL(url + '/oauth/register');
    await page.locator('input[name="username"]').fill('fixture-reader');
    await page.locator('form:has(input[name="username"]) button[type=submit]').click();
  }
  await page.waitForURL(url + '/');
  for (const suffix of ['', '/en/privacy', '/en/abuse']) {
    assert.ok(await page.locator('a[href="https://utilibre.org' + suffix + '"]').count() >= 1);
  }
  const settings = await page.goto(url + '/-/settings');
  assert.equal(settings.status(), 200);
  assert.equal(page.url(), url + '/-/settings');
  assert.equal((await ctx.request.get(url + '/-/admin-panel')).status(), 404);
  if (phase === 'return') {
    // This disposable OIDC-only reader has no other way to sign in.
    const auth = url + '/-/settings/authentication';
    const linked = page.locator('form[action$="/oauth/openid-connect/unlink"]');
    assert.equal((await page.goto(auth)).status(), 200);
    assert.equal(await linked.getAttribute('method'), 'post');
    page.once('dialog', dialog => dialog.accept());
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url() === auth && r.request().isNavigationRequest()),
      linked.locator('button[type=submit]').click(),
    ]);
    assert.equal(response.status(), 200);
    await linked.waitFor();
    assert.deepEqual(unlink, [{method: 'POST', status: 302}]);
    await page.locator('#user-menu-trigger').click();
    await page.locator('form[action$="/-/logout"] button').click();
    await page.waitForURL(url + '/-/all');
    assert.deepEqual(logout, ['POST']);
    const after = await ctx.request.get(url + '/-/settings', {maxRedirects: 0});
    assert.ok([302, 303].includes(after.status()));
    assert.equal((await page.goto(url + '/-/login')).status(), 200);
    await page.locator('a[href$="/oauth/openid-connect"]').click();
    await page.waitForURL(url + '/');
    assert.equal((await page.goto(auth)).status(), 200);
    await linked.waitFor();
  }
  assert.deepEqual({unexpected, pageErrors, limited}, {unexpected: 0, pageErrors: 0, limited: 0});
  console.log(JSON.stringify({phase, version: browser.version(), settings: true, admin: false,
    loginFormDisabled: true, footer: true, logout, unlink, unexpected, pageErrors, limited}));
} finally {
  await browser.close();
}
