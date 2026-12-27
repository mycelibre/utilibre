// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';

async function observe(page: Page, origin: string) {
  let external = 0;
  await page.context().route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external++;
    return route.abort();
  });
  return () => expect(external).toBe(0);
}

async function discovery(page: Page, lang: string) {
  const path = '/' + lang + '/atom.xml';
  await expect(page.locator('head link[type="application/atom+xml"]')).toHaveAttribute('href', 'https://utilibre.org' + path);
  await expect(page.locator('footer a[href$="/atom.xml"]')).toHaveAttribute('href', path);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test('workshops print on request and language changes keep Atom discovery in sync', async ({ page }, info) => {
  const origin: string = info.config.metadata.ssrUrl;
  const localOnly = await observe(page, origin);
  await page.addInitScript(() => { window.print = () => { document.body.dataset.printed = 'yes'; }; });
  await page.goto(origin + '/es/talleres');
  const print = page.getByRole('button', { name: 'Imprimir actividades' });
  await expect(print).toBeVisible();
  await discovery(page, 'es');
  await expect(page.locator('body')).not.toHaveAttribute('data-printed', 'yes');
  await print.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes');
  await page.emulateMedia({ media: 'print' });
  await expect(print).toBeHidden();
  await expect(page.locator('article.lesson')).toHaveCount(3);
  await expect(page.locator('#merge [data-print-url]')).toHaveAttribute('data-print-url', 'https://utilibre.org/es/unir-pdf');
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.language-switch a[lang="en"]').click();
  await expect(page.getByRole('button', { name: 'Print activities' })).toBeVisible();
  await discovery(page, 'en');
  await page.locator('main a[href="/en/privacy-tests"]').press('Enter');
  await expect(page.locator('#cleaner pre')).toContainText('PRIVATE-test');
  await discovery(page, 'en');
  await page.goBack();
  await expect(page.locator('main article')).toHaveCount(3);
  await page.goForward();
  await expect(page.locator('main article')).toHaveCount(2);
  await discovery(page, 'en');
  const response = page.waitForResponse(origin + '/en/atom.xml');
  await page.locator('footer a[href="/en/atom.xml"]').click();
  expect((await response).headers()['content-type']).toBe('application/atom+xml; charset=utf-8');
  localOnly();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('read experiments and get samples on a narrow screen', async ({ page }, info) => {
    const origin: string = info.config.metadata.ssrUrl;
    const localOnly = await observe(page, origin);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(origin + '/es/pruebas-de-privacidad#pdf');
    await expect(page.locator('#pdf')).toBeVisible();
    await discovery(page, 'es');
    await page.locator('main a[href="/es/talleres"]').press('Enter');
    await expect(page.locator('main button')).toHaveCount(0);
    await expect(page.locator('main a[download]')).toHaveCount(3);
    await discovery(page, 'es');
    await page.locator('.language-switch a[lang="en"]').press('Enter');
    await expect(page.locator('#photo a[download]')).toHaveAttribute('href', '/examples/fictional-image.jpg');
    await discovery(page, 'en');
    localOnly();
  });
});
