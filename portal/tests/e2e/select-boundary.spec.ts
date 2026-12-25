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
