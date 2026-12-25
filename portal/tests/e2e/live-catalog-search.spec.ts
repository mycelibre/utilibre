import { expect, test } from '@playwright/test';
const config = {
  projectName: 'Utilibre', defaultLanguage: 'en', supportUrl: '',
  publicPdfUrl: 'https://pdf.utility.test/', publicRssUrl: 'https://rss.utility.test/',
  publicPasteUrl: 'https://paste.utility.test/', publicQrToolsUrl: 'https://qr.utility.test/',
  publicMumbleUrl: 'mumble://mumble.utilibre.org:64738/',
  enabledServices: ['bentopdf', 'freshrss', 'privatebin', 'qr-offline', 'mumble'],
};
for (const language of ['en', 'es']) {
  test(`${language}: live search keeps focus, filters locally and preserves navigation`, async ({ page }) => {
    await page.route('**/_portal/config', route => route.fulfill({ json: config }));
    await page.goto(`/${language}/?group=reading&view=all`);
    await expect(page.locator('.theme-toggle')).toBeEnabled();
    await expect(page.locator('.catalog-views a')).toHaveCount(7);
    for (const view of ['browser', 'share', 'readers']) await expect(page.locator(`.catalog-views a[href*="view=${view}"]`)).toHaveCount(1);
    await expect(page.locator('.catalog-views a[href*="view=pilots"]')).toHaveCount(0);
    const field = page.locator('#catalog-query');
    const requests: string[] = [];
    page.on('request', request => requests.push(request.url()));
    const historyLength = await page.evaluate(() => history.length);
    await field.focus(); await field.fill('pdf');
    await expect(page.locator('[data-catalog-id="bentopdf"]')).toBeVisible();
    await expect(field).toBeFocused();
    await expect(page.locator('.task-navigation [aria-current]')).toHaveCount(0);
    await expect(page.locator('.catalog-views [aria-current]')).toHaveText(language === 'es' ? 'Todas las tareas' : 'All tasks');
    await page.waitForTimeout(450);
    expect(new URL(page.url()).searchParams.has('q')).toBe(false);
    expect(new URL(page.url()).searchParams.has('group')).toBe(true);
    await expect(page.locator('a[href*="q=pdf"]')).toHaveCount(0);
    await field.fill('a-query-with-no-matching-tool');
    await expect(page.locator('.catalog-ledger-row')).toHaveCount(0);
    await page.waitForTimeout(450);
    const leaked = await page.evaluate(() => [location.href,...Array.from(document.links, a => a.href),
      JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(value => value.includes('a-query-with-no-matching-tool')));
    expect(leaked).toBe(false);
    await expect(page.locator('.catalog-result-count')).toContainText('0');
    await field.fill('');
    await expect(page.locator('[data-catalog-id="bentopdf"]')).toBeVisible();
    await expect(page.locator('[data-catalog-id="privatebin"]')).toBeVisible();
    await expect(page.locator('[data-catalog-id="mumble"] .catalog-ledger-launch')).toHaveAttribute('href', config.publicMumbleUrl);
    await field.fill('mumble');
    await expect(page.locator('[data-catalog-id="mumble"]')).toBeVisible();
    await expect(page.locator('.catalog-ledger-row')).toHaveCount(1);
    await expect(page.locator('.catalog-views [aria-current]')).toHaveText(language === 'es' ? 'Todas las tareas' : 'All tasks');
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await field.fill('qr'); await field.press('Enter');
    await expect(page).toHaveURL(/q=qr/);
    await expect(page.locator('[data-catalog-id="qr-offline"]')).toBeVisible();
    await page.locator('.catalog-clear').click();
    await expect(field).toHaveValue('');
    await page.goBack();
    await expect(field).toHaveValue('qr');
    await expect(page.locator('[data-catalog-id="qr-offline"]')).toBeVisible();
  });
}
test('composition waits for completed text and rapid edits use the latest query', async ({ page }) => {
  await page.route('**/_portal/config', route => route.fulfill({ json: config }));
  await page.goto('/en/?q=qr&view=all');
  await expect(page.locator('.theme-toggle')).toBeEnabled();
  const field = page.locator('#catalog-query');
  await field.evaluate((input: HTMLInputElement) => {
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    input.value = 'pdf'; input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
  });
  await expect(page.locator('[data-catalog-id="qr-offline"]')).toBeVisible();
  await field.dispatchEvent('compositionend');
  await expect(page.locator('[data-catalog-id="bentopdf"]')).toBeVisible();
  await field.fill('unmatched'); await field.fill('privatebin');
  await expect(page.locator('[data-catalog-id="privatebin"]')).toBeVisible();
  await expect(page.locator('[data-catalog-id="bentopdf"]')).toHaveCount(0);
  await page.waitForTimeout(450);
  expect(new URL(page.url()).searchParams.get('q')).toBe('qr');
  await page.reload();
  await expect(field).toHaveValue('qr');
});

for (const language of ['en','es']) test(language+' filters the visible draft without reviving the submitted query',async({page})=>{
  await page.route('**/_portal/config',route=>route.fulfill({json:config}));
  await page.goto('/'+language+'/?q=qr&view=all');
  const field=page.locator('#catalog-query');
  const draft=language==='en'?'combine two PDFs':'juntar dos PDF';
  await field.fill(draft);
  const pdf=page.locator('[data-catalog-id="bentopdf"]');
  await expect(pdf).toBeVisible();
  const link=page.locator('.catalog-views a[href*="view=browser"]');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(field).toHaveValue(draft);
  await expect(link).toHaveAttribute('aria-current','page');
  await expect(pdf).toBeVisible();
  await page.locator('.task-index-list a').first().click();
  await expect(field).toHaveValue(draft);
  await expect(page.locator('.task-index-list [aria-current]')).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get('q')).toBe('qr');
  expect(await page.evaluate(value=>[...document.links].some(a=>decodeURIComponent(a.href).includes(value)),draft)).toBe(false);
});
