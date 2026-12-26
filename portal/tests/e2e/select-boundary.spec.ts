// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';

for (const language of ['en', 'es']) {
  test(language + ' guest discovery stays on the portal until a tool is opened', async ({ context, page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    let outside = 0;
    let writes = 0;
    let sockets = 0;
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) {
        outside++;
        return route.abort();
      }
      if (request.method() !== 'GET') writes++;
      if (url.pathname === '/_portal/config') return route.fulfill({ json: {
        projectName: 'Utilibre', defaultLanguage: 'en', supportUrl: '',
        publicPdfUrl: 'https://pdf.utility.test/', enabledServices: ['bentopdf'],
      } });
      return route.continue();
    });
    page.on('websocket', () => { sockets++; });
    await page.goto('/' + language + '/');
    const field = page.locator('#catalog-query');
    await expect(field).toBeEnabled();
    await field.focus();
    await field.pressSequentially(language === 'en' ? 'merge pdf' : 'unir pdf');
    await expect(page.locator('[data-catalog-id="bentopdf"]')).toBeVisible();
    await expect(field).toBeFocused();
    await page.waitForLoadState('networkidle');
    expect((await context.cookies()).length).toBe(0);
    expect(await page.evaluate(() => (localStorage.length + sessionStorage.length))).toBe(0);
    expect({ outside, writes, sockets }).toEqual({ outside: 0, writes: 0, sockets: 0 });
  });
}

for (const language of ['en', 'es']) {
  test(language + ' served guest discovery uses the real local config and survives enlarged text', async ({ context, page }, info) => {
    const origin: string = info.config.metadata.ssrUrl;
    const draft = 'synthetic-unsent-947';
    const events = { outside: 0, writes: 0, sockets: 0, leaked: 0, cookies: 0 };
    await context.route('**/*', route => {
      const request = route.request();
      if (request.url().includes(draft) || request.headers().referer?.includes(draft)) events.leaked++;
      if (new URL(request.url()).origin !== origin) {
        events.outside++;
        return route.abort();
      }
      if (request.method() !== 'GET') events.writes++;
      return route.continue();
    });
    page.on('websocket', () => { events.sockets++; });
    page.on('response', response => {
      if (Object.hasOwn(response.headers(), 'set-cookie')) events.cookies++;
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(origin + '/' + language + '/');
    await expect(page.locator('.site-header')).toHaveAttribute('data-interactive', 'true');
    await expect(page.locator('.home-difference')).toContainText(language === 'en'
      ? 'Cloudflare counts visits by IP address' : 'Cloudflare cuenta las visitas por dirección IP');
    const field = page.locator('#catalog-query');
    await expect(field).toHaveAccessibleName(/\S/);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await field.focus();
    await field.pressSequentially(draft);
    await page.waitForTimeout(500);
    await expect(page.locator('[data-catalog-id="bentopdf"]')).toHaveCount(0);
    await expect(page.locator('a[href*="' + draft + '"]')).toHaveCount(0);
    expect(page.url()).not.toContain(draft);
    await page.keyboard.press('Control+a');
    await field.pressSequentially(language === 'en' ? 'combine two PDFs' : 'juntar dos PDF');
    const card = page.locator('[data-catalog-id="bentopdf"]');
    await expect(card).toBeVisible();
    await expect(card.locator('a[href^="https://pdf.utility.test/"]').first()).toBeVisible();
    await expect(field).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.catalog-search button[type=submit]')).toBeFocused();
    await page.waitForLoadState('networkidle');
    const widths = [page.viewportSize()!.width, 1024, 939, 840, 393, 320];
    for (const width of new Set(widths)) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeInViewport();
    }
    expect(await context.cookies()).toHaveLength(0);
    expect(await page.evaluate(async () => ({
      local: localStorage.length, session: sessionStorage.length,
      databases: typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).length : 0,
      caches: (await caches.keys()).length,
      workers: (await navigator.serviceWorker.getRegistrations()).length,
    }))).toEqual({ local: 0, session: 0, databases: 0, caches: 0, workers: 0 });
    expect(events).toEqual({ outside: 0, writes: 0, sockets: 0, leaked: 0, cookies: 0 });
  });
}
