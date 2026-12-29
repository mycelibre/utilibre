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
  await expect(page.locator('article.lesson')).toHaveCount(4);
  await expect(page.locator('#merge [data-print-url]')).toHaveAttribute('data-print-url', 'https://utilibre.org/es/unir-pdf');
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.language-switch a[lang="en"]').click();
  await expect(page.getByRole('button', { name: 'Print activities' })).toBeVisible();
  await discovery(page, 'en');
  await page.locator('main a[href="/en/privacy-tests"]').press('Enter');
  await expect(page.locator('#cleaner pre')).toContainText('PRIVATE-test');
  await discovery(page, 'en');
  await page.goBack();
  await expect(page.locator('main article')).toHaveCount(4);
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
    await expect(page.locator('main a[download]')).toHaveCount(5);
    await discovery(page, 'es');
    await page.locator('.language-switch a[lang="en"]').press('Enter');
    await expect(page.locator('#photo a[download]')).toHaveAttribute('href', '/examples/fictional-image.jpg');
    await discovery(page, 'en');
    localOnly();
  });
});

for (const javaScriptEnabled of [false, true]) {
  test.describe(`receipt exercise, JavaScript ${javaScriptEnabled}`, () => {
    test.use({ javaScriptEnabled, colorScheme: 'dark' });
    test('checks both local PDF downloads and reveals the explanation by keyboard in both languages', async ({ page }, info) => {
      const origin: string = info.config.metadata.ssrUrl;
      const localOnly = await observe(page, origin);
      await page.setViewportSize({ width: 320, height: 640 });
      for (const [lang, path] of [['es', '/es/talleres'], ['en', '/en/workshops']] as const) {
        await page.goto(origin + path + '#redaction');
        const lesson = page.locator('#redaction');
        const explanation = lesson.locator('details p');
        await expect(explanation).toBeHidden();
        await lesson.locator('summary').press('Enter');
        await expect(explanation).toBeVisible();
        await expect(explanation).toContainText('PATIO-42');
        await discovery(page, lang);
        for (const letter of ['a', 'b']) {
          const file = `pdf-receipt-${lang}-${letter}.pdf`;
          const link = lesson.locator(`a[href="/examples/${file}"]`);
          const [download] = await Promise.all([page.waitForEvent('download'), link.press('Enter')]);
          expect(download.suggestedFilename()).toBe(file);
          expect(await download.failure()).toBeNull();
          const response = await page.request.get(origin + '/examples/' + file, { maxRedirects: 0 });
          expect(response.status()).toBe(200);
          expect(response.headers()['content-type']).toContain('application/pdf');
          const pdf = (await response.body()).toString('ascii');
          expect(pdf.startsWith('%PDF-')).toBe(true);
          expect(pdf).toContain('PATIO-42');
          expect(pdf.includes('Calle Falsa 123')).toBe(letter === 'a');
          expect(pdf).not.toMatch(/\/(?:URI|JavaScript|EmbeddedFile|OpenAction|Author)\b/);
        }
      }
      localOnly();
    });
  });
}
