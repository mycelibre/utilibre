import { expect, test } from '@playwright/test';

for (const language of ['en', 'es']) {
  test(`navigation reflows with enlarged ${language} text without losing controls`, async ({ page }) => {
    for (const width of [1280, 960, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(language === 'es' ? '/es/guias' : '/en/guides');
      await expect(page.locator('.site-header')).toHaveAttribute('data-interactive', 'true');
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await page.evaluate(() => document.fonts.ready);
      const toggle = page.locator('.menu-toggle');
      await expect(toggle).toBeVisible();
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const links = page.locator('.main-nav a');
      await expect(links).toHaveCount(5);
      for (const link of await links.all()) {
        await expect(link).toBeVisible();
        const box = await link.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      }
      await expect(page.locator('.language-switch a[lang="en"]')).toBeVisible();
      await expect(page.locator('.language-switch a[lang="es"]')).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    }
  });
}

test('enlarged navigation remains usable without JavaScript', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.config.metadata.ssrUrl, javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto('/es/guias');
    await expect(page.locator('.main-nav a').last()).toBeVisible();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    for (const link of await page.locator('.main-nav a').all()) await expect(link).toBeVisible();
    await expect(page.locator('.menu-toggle')).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.locator('.main-nav a').last().click();
    await expect(page).toHaveURL(/\/es\/estado$/);
  } finally { await context.close(); }
});

test('privacy and contact pages fit narrow screens with double-size text', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of ['/en/security', '/es/seguridad', '/en/abuse', '/es/denunciar-abuso',
    '/en/privacy', '/es/privacidad', '/en/your-data', '/es/tus-datos', '/en/transparency', '/es/transparencia']) {
    await page.goto(info.config.metadata.ssrUrl + path);
    await expect(page.locator('.site-header')).toHaveAttribute('data-interactive', 'true');
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = '200%';
      for (const entry of document.querySelectorAll<HTMLDetailsElement>('.inventory-entry')) entry.open = true;
      await document.fonts.ready;
    });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(overflow, path).toBe(0);
  }
});

for (const language of ['en', 'es']) {
  test(language + ' service tables keep related values and links together at 200% text', async ({ page }) => {
    await page.route('**/_portal/config', route => route.fulfill({ json: {
      projectName: 'Utilibre', enabledServices: ['privatebin'], publicPasteUrl: 'https://paste.utility.test/',
    } }));
    const es = language === 'es';
    for (const path of es ? ['/es/privacidad', '/es/tus-datos'] : ['/en/privacy', '/en/your-data']) {
      await page.goto(path);
      const table = page.locator('.retention-table');
      const row = table.locator('tbody tr').first();
      await expect(row.getByRole('link')).toBeVisible();
      await page.setViewportSize({ width: 320, height: 800 });
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      const fits = await table.evaluate(t => {
        const container = t.parentElement!;
        return container.scrollWidth === container.clientWidth &&
          [...t.querySelectorAll('tbody tr > *')].every(cell => cell.clientWidth >= container.clientWidth - 1);
      });
      expect.soft(fits, path).toBe(true);
      await expect(table.getByRole('columnheader', { name: es ? 'Servicio' : 'Service' })).toHaveCount(1);
      await expect(row.getByRole('rowheader')).toHaveCount(1);
      await expect(row.locator('.stacked-label')).toBeVisible();
      await row.getByRole('link').focus();
      await expect(row.getByRole('link')).toBeFocused();
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.evaluate(() => { document.documentElement.style.fontSize = '100%'; });
      await expect(row.locator('.stacked-label')).toBeHidden();
      expect(await row.evaluate(tr => tr.children[0]!.getBoundingClientRect().right <= tr.children[1]!.getBoundingClientRect().left + 1)).toBe(true);
    }
  });
}
