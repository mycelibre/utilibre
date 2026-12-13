import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '../../portal/node_modules/playwright/index.mjs';

const [origin, credentials] = process.argv.slice(2);
const target = new URL(origin);
assert(['127.0.0.1', 'wishlist.utilibre.org'].includes(target.hostname));
assert(target.hostname === '127.0.0.1' || target.protocol === 'https:');
const admin = JSON.parse(await readFile(credentials, 'utf8'));
const browser = await chromium.launch();
let step = 'load login';
try {
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === target.origin) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const login = await page.goto(new URL('/login?direct=1', target).href);
  assert.equal(login?.status(), 200);
  step = 'submit login';
  await page.locator('[name="username"]').fill(admin.username);
  await page.locator('[name="password"]').fill(admin.password);
  await page.locator('form').filter({ has: page.locator('[name="password"]') })
    .locator('button.preset-filled-primary-500:not([type="button"])').click();
  await page.waitForURL(url => !url.pathname.startsWith('/login'));
  step = 'open admin settings';
  const settings = await page.goto(new URL('/admin/settings', target).href);
  assert.equal(settings?.status(), 200);
  assert.equal(new URL(page.url()).pathname, '/admin/settings');
  console.log('Authenticated admin access passed');
} catch (error) {
  // Avoid Playwright call logs containing credentials or database values.
  console.error(`Authenticated admin check failed at ${step} (${error.name})`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
