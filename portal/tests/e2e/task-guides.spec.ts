import { expect, test } from '@playwright/test';

test('task guides preserve language, launch access, anchors and usable mobile layout', async ({ page }) => {
  await page.route('**/_portal/config', (route) => route.fulfill({ json: {
    projectName: 'Utilibre', publicPortalOrigin: 'https://utilibre.org', defaultLanguage: 'en',
    supportUrl: 'https://liberapay.com/example/',
    publicPdfUrl: 'https://pdf.utility.test/', publicQrToolsUrl: 'https://qrtools.utility.test/', publicQrUrl: 'https://qr.utility.test/',
    enabledServices: ['bentopdf', 'qr-offline', 'miniqr'], listedServices: [],
  } }));
  await page.goto('/en/guides');
  await page.getByRole('link', { name: 'PDF / OCR', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/pdf-tools$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Merge PDFs or recognize scanned text');
  await page.getByRole('navigation', { name: 'Choose language' }).getByRole('link', { name: 'ES', exact: true }).click();
  await expect(page).toHaveURL(/\/es\/herramientas-pdf$/);
  await expect(page.locator('.guide-actions a').first()).toHaveAttribute('href', 'https://pdf.utility.test/es/merge-pdf.html');
  await expect(page.locator('.guide-actions a').first()).toHaveAttribute('target', '_blank');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  const pendingDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Descargar ejemplo A (PDF)' }).click();
  expect((await pendingDownload).suggestedFilename()).toBe('pdf-es-a.pdf');
  await page.goto('/es/herramientas-pdf#ocr');
  await expect(page.locator('#ocr')).toBeInViewport();
  await page.getByRole('link', { name: 'Ayuda para códigos QR', exact: true }).click();
  await expect(page.locator('.guide-actions a').first()).toHaveAttribute('href', 'https://qrtools.utility.test/?lang=es');
  await expect(page.locator('#main-content')).toContainText('No cifra esos datos');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  // Native text fragments must not be swallowed by the SPA click handler.
  const intercepted = await page.evaluate(() => {
    const anchor = document.createElement('a');
    anchor.href = `${location.pathname}#:~:text=Wi-Fi`;
    document.body.append(anchor);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    anchor.dispatchEvent(event);
    anchor.remove();
    return event.defaultPrevented;
  });
  expect(intercepted).toBe(false);
  for (const width of [780, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  }
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'Browser guides' : 'Server-rendered guides', () => {
    test.use({ javaScriptEnabled });
    test('route-specific guides work in both languages and stay off the homepage', async ({ page }, info) => {
      const scripts: string[] = [];
      page.on('request', request => {
        if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
      });
      const base = info.config.metadata.ssrUrl;
      const chunks = () => scripts.filter(name => /\/(task-guides|offline-tools)-/.test(name));
      await page.goto(base + '/es/');
      if (javaScriptEnabled) await expect(page.locator('.site-header')).toHaveAttribute('data-interactive', 'true');
      expect(chunks()).toEqual([]);
      for (const [path, title, module] of [
        ['/en/pdf-tools', 'Merge PDFs', 'task-guides'], ['/es/herramientas-pdf', 'Uní PDF', 'task-guides'],
        ['/en/qr-codes', 'Create a QR', 'task-guides'], ['/es/codigos-qr', 'Creá un QR', 'task-guides'],
        ['/en/offline-tools', 'Take QR Tools offline', 'offline-tools'],
        ['/es/herramientas-sin-conexion', 'Usá QR Tools sin conexión', 'offline-tools'],
      ] as const) {
        scripts.length = 0;
        await page.goto(base + path);
        if (javaScriptEnabled) await expect(page.locator('.site-header')).toHaveAttribute('data-interactive', 'true');
        await expect(page.locator('main h1')).toContainText(title);
        await expect(page.locator('html')).toHaveAttribute('lang', path.slice(1, 3));
        expect(chunks().map(file => file.split('/').pop()!.startsWith(module + '-'))).toEqual(javaScriptEnabled ? [true] : []);
      }
    });
  });
}
