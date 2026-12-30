import { expect, test, type Page, type Request } from '@playwright/test';
import { catalog, localized } from '../../src/catalog/catalog';
import { toolPath } from '../../src/routes';

const featuredIds = ['searxng', 'redlib', 'privatebin', 'freshrss'] as const;

const baseConfig = {
  projectName: 'Utilibre', projectTagline: '', projectTaglineEn: '', projectTaglineEs: '',
  sourceCodeUrl: '', supportUrl: '', contactUrl: '', publicSearchUrl: '', publicRedditUrl: '',
  publicRssUrl: '', publicPasteUrl: '',
  enabledServices: [], defaultLanguage: 'en',
} as const;

const featuredConfig = {
  ...baseConfig,
  publicSearchUrl: 'https://search.utility.test/',
  publicRedditUrl: 'https://reddit.utility.test/',
  publicPasteUrl: 'https://paste.utility.test/',
  publicRssUrl: 'https://rss.utility.test/',
  enabledServices: ['searxng', 'redlib', 'freshrss', 'privatebin'],
};

async function mockConfig(page: Page, config: Record<string, unknown>): Promise<void> {
  await page.route('**/_portal/config', async (route) => route.fulfill({ json: config }));
}

function catalogRows(page: Page) {
  return page.locator('.catalog-ledger-row[data-catalog-id]');
}

function languageNavigation(page: Page, name: 'Choose language' | 'Elegir idioma') {
  return page.getByRole('navigation', { name });
}

test('PDF relevance, direct tasks, disclosure and one-click local saving', async ({ page }) => {
  await mockConfig(page, { ...baseConfig, publicPdfUrl: 'https://pdf.utility.test/', publicQrToolsUrl: 'https://qrtools.utility.test/', enabledServices: ['bentopdf', 'qr-offline'] });
  for (const lang of ['es', 'en']) {
    await page.goto(`/${lang}/?q=pdf&view=all`);
    const first = catalogRows(page).first();
    await expect(first).toHaveAttribute('data-catalog-id', 'bentopdf');
    await expect(first.locator('.catalog-help')).not.toHaveAttribute('open');
    const prefix = lang === 'es' ? '/es' : '';
    for (const path of ['merge-pdf.html', 'compress-pdf.html', 'ocr-pdf.html']) await expect(first.locator(`a[href="https://pdf.utility.test${prefix}/${path}"]`)).toBeVisible();
    await first.locator('.catalog-help summary').click();
    await expect(first.locator('.catalog-guide-link')).toHaveAttribute('href', lang === 'es' ? '/es/guias/documentos-escaneados' : '/en/guides/scanned-documents');
    await expect(first.getByRole('link', { name: lang === 'es' ? 'Datos y privacidad de esta herramienta' : 'Data and privacy for this tool' }))
      .toHaveAttribute('href', lang === 'es' ? '/es/transparencia#privacy-bentopdf' : '/en/transparency#privacy-bentopdf');
    const saves: string[] = [];
    const listener = (request: Request) => saves.push(request.url());
    page.on('request', listener);
    await first.locator('.catalog-save').focus(); await page.keyboard.press('Enter');
    await expect(first.locator('.catalog-save-status')).toBeVisible();
    expect(new URL(page.url()).searchParams.get('q')).toBe('pdf');
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('portal.toolkits.v1')))! ).collections[0].tools).toEqual(['bentopdf']);
    expect(saves).toEqual([]); page.off('request', listener);
    await first.locator('.catalog-save').click();
    await expect(page.locator('[data-tool-id="bentopdf"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  }
});

test('Spanish is complete, preserves tools when switched, and fits a mobile viewport', async ({ page }) => {
  await mockConfig(page, { ...baseConfig, publicRedditUrl: 'https://reddit.utility.test/', enabledServices: ['redlib'] });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/es/herramientas/abrir-con-privacidad');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abrir un enlace de Reddit con Redlib');
  await expect(page.getByLabel('URL pública compatible')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/\b(undefined|null)\b/);
  await languageNavigation(page, 'Elegir idioma').getByRole('link', { name: 'EN', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/tools\/open-privately$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Open a Reddit link through Redlib');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

test('first visit follows Spanish browser preference and manual choice persists locally', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'es-GT' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page).toHaveURL(/\/es\/$/);
  await languageNavigation(page, 'Elegir idioma').getByRole('link', { name: 'EN', exact: true }).click();
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\/$/);
  await context.close();
});

test('browser language preference uses the first supported language', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['en-US', 'es-GT'] }));
  const page = await context.newPage();
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\/$/);
  await context.close();
});

test('public discovery separates existing-account access from anonymous tools', async ({ page }) => {
  await mockConfig(page, featuredConfig);
  await page.goto('/en/?view=public');
  await expect(page.locator('.task-navigation a[aria-current="page"]')).toHaveCount(0);
  await expect(page.locator('.catalog-views a[aria-current="page"]')).toHaveText('Use now');
  const bundled = [['opentimestamps', '/ots/en.html'], ['c2pa', '/credentials/?lang=en']] as const;
  await expect(catalogRows(page)).toHaveCount(4 + bundled.length);
  for (const [id, href] of bundled) {
    const row = page.locator(`[data-catalog-id="${id}"]`);
    await expect(row.locator('.catalog-ledger-launch')).toHaveAttribute('href', href);
    await expect(row.locator('a[href="https://github.com/mycelibre/utilibre"]')).toHaveCount(1);
  }
  expect(await catalogRows(page).evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.catalogId))).not.toContain('freshrss');
  const launchLinks = page.locator('.catalog-ledger-launch');
  await expect(launchLinks).toHaveCount(4 + bundled.length);
  for (const link of await launchLinks.all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(link).toHaveAttribute('aria-label', /opens in a new tab/);
    if ((await link.getAttribute('href'))?.startsWith('https:')) await expect(link.locator('.catalog-ledger-external-cue')).toHaveText('↗');
  }
  await page.locator('[data-catalog-id="searxng"] .catalog-help summary').click();
  await expect(page.locator('[data-catalog-id="searxng"]').getByRole('link', { name: 'Powered by: SearXNG' }))
    .toHaveAttribute('href', 'https://github.com/searxng/searxng');
});

test('expanded toolbox is gated, bilingual, and launches within the first mobile viewport', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'mobile') await page.setViewportSize({ width: 375, height: 812 });
  const config = { ...featuredConfig, supportUrl: 'https://liberapay.com/example-donation-fixture/',
    publicPdfUrl: 'https://pdf.utility.test/', publicConvertUrl: 'https://convert.utility.test/',
    publicToolsUrl: 'https://tools.utility.test/', publicDeveloperToolsUrl: 'https://dev.utility.test/',
    publicZipUrl: 'https://zip.utility.test/', publicChartsUrl: 'https://charts.utility.test/',
    publicAudioUrl: 'https://audio.utility.test/', publicPaintUrl: 'https://paint.utility.test/',
    publicEncryptUrl: 'https://hat.utility.test/', publicDrawUrl: 'https://draw.utility.test/', publicQrUrl: 'https://qr.utility.test/',
    publicBridgeUrl: 'https://bridge.utility.test/', publicNotifyUrl: 'https://notify.utility.test/',
    publicSecretUrl: 'https://secret.utility.test/', publicDropUrl: 'https://drop.utility.test/', publicStatusUrl: 'https://status.utility.test/',
    publicPythonUrl: 'https://python.utility.test/', publicTranscribeUrl: 'https://transcribe.utility.test/',
    publicWakapiUrl: 'https://wakapi.utility.test/',
    publicBinternetUrl: 'https://binternet.utility.test/',
    publicGothubUrl: 'https://gothub.utility.test/',
    publicTranslateUrl: 'https://translate.utility.test/',
    publicBooksUrl: 'https://books.utility.test/', publicFourgetUrl: 'https://4get.utility.test/',
    publicOverflowUrl: 'https://overflow.utility.test/', publicTwitchUrl: 'https://twitch.utility.test/',
    publicDegoogUrl: 'https://degoog.utility.test/', publicQrToolsUrl: 'https://qrtools.utility.test/',
    publicInstagramUrl: 'https://gram.utility.test/',
    publicMumbleUrl: 'mumble://mumble.utilibre.org:64738/',
    publicLyricsUrl: 'https://lyrics.utility.test/',
    publicResumeUrl: 'https://cv.utility.test/', publicDesignUrl: 'https://design.utility.test/', publicBudgetUrl: 'https://budget.utility.test/',
    listedServices: ['whisper-web', 'jupyterlite', 'reactive-resume', 'penpot', 'actual', 'rallly', 'breezewiki', 'wakapi', 'priviblur', 'mezzo', 'fmd', 'lrclib', 'libremdb', 'degoog', 'fourget', 'safetwitch', 'anonymousoverflow', 'gothub', 'binternet', 'translite'],
    enabledServices: catalog.filter((entry) => entry.kind === 'service').map((entry) => entry.id),
  };
  await mockConfig(page, config);
  for (const language of ['en', 'es'] as const) {
    await page.emulateMedia({ colorScheme: language === 'es' ? 'dark' : 'light' });
    await page.goto(`/${language}/?view=all`);
    await expect(catalogRows(page).first()).toBeVisible();
    expect(await catalogRows(page).count()).toBeGreaterThan(45);
    await expect(page.locator('.catalog-result-count')).toContainText(String(await catalogRows(page).count()));
    await expect(page.locator('[data-catalog-id="zip-manager"] .catalog-ledger-launch')).toHaveAttribute('href', `https://zip.utility.test/?lang=${language}`);
    await expect(page.locator('[data-catalog-id="minipaint"] .catalog-ledger-launch')).toHaveAttribute('href', `https://paint.utility.test/?lang=${language}`);
    await expect(page.locator('[data-catalog-id="rawgraphs"] .catalog-ledger-launch')).toHaveAttribute('href', 'https://charts.utility.test/');
    await expect(page.locator('[data-catalog-id="omni-csv-json"] .catalog-ledger-launch')).toHaveAttribute('href', `https://tools.utility.test/csv/csv-to-json?lng=${language}`);
    await page.locator('[data-catalog-id="omni-csv-json"] .catalog-help summary').click();
    await expect(page.locator('[data-catalog-id="omni-csv-json"] a[href="https://tools.utility.test/utilibre-source/"]')).toBeVisible();
    await page.locator('[data-catalog-id="omni-csv-json"] .catalog-help summary').click();
    await expect(page.locator('[data-catalog-id="lrclib"] .catalog-ledger-launch')).toHaveAttribute('href', 'https://lyrics.utility.test/');
    await expect(page.locator('.task-navigation a')).toHaveCount(5);
    await expect(page.locator('.task-scroll-cue')).toHaveText(language==='es'?'5 grupos · deslizá':'5 groups · scroll');
    const mumbleLink=page.locator('[data-catalog-id="mumble"] .catalog-ledger-launch');
    await expect(mumbleLink).toHaveAttribute('href','mumble://mumble.utilibre.org:64738/');
    await expect(mumbleLink).not.toHaveAttribute('target','_blank');
    await expect(page.locator('[data-catalog-id="degoog"] .catalog-ledger-launch')).toHaveAttribute('href', 'https://degoog.utility.test/');
    await expect(page.locator('[data-catalog-id="qr-offline"] .catalog-ledger-launch')).toHaveAttribute('href', `https://qrtools.utility.test/?lang=${language}`);
    await expect(page.locator('[data-catalog-id="kittygram"] .catalog-ledger-launch')).toHaveAttribute('href', 'https://gram.utility.test/');
    await expect(page.locator('[data-catalog-id="biblioreads"] .catalog-ledger-launch')).toHaveAttribute('href', 'https://books.utility.test/');
    await expect(page.locator('[data-catalog-id="safetwitch"] .catalog-ledger-launch')).toHaveAttribute('href', `https://twitch.utility.test/utilibre-language.html?lang=${language}`);
    await expect(page.locator('[data-catalog-id="gothub"] .catalog-ledger-launch')).toHaveAttribute('href', 'https://gothub.utility.test/');
    await expect(page.locator('[data-catalog-id="translite"] .catalog-ledger-launch')).toHaveAttribute('href', `https://translate.utility.test/?tl=${language}`);
    await expect(page.locator('[data-catalog-id="binternet"] .catalog-ledger-launch')).toHaveAttribute('href', 'https://binternet.utility.test/');
    await expect(page.locator('[data-catalog-id="binternet"] .catalog-quick-link')).toHaveAttribute('href', /^http:\/\/[a-z2-7]{56}\.onion\/$/);
    for (const id of ['rallly', 'breezewiki', 'priviblur', 'mezzo', 'fmd']) {
      const row = page.locator(`[data-catalog-id="${id}"]`);
      await expect(row.locator('.catalog-ledger-unavailable')).toHaveText(language === 'es' ? 'Todavía no disponible' : 'Not open yet');
      await expect(row.locator('.catalog-ledger-launch')).toHaveCount(0);
    }
    for (const id of ['reactive-resume', 'penpot', 'actual', 'wakapi']) {
      const row = page.locator(`[data-catalog-id="${id}"]`);
      if (id !== 'actual') {
        await expect(row.locator('.catalog-ledger-access').first()).toContainText(language === 'es' ? 'Servicio retirado' : 'Service retired');
        await expect(row.locator('.catalog-ledger-launch')).toHaveCount(0);
        await expect(row.locator('a[href^="mailto:"]')).toHaveCount(0);
        continue;
      }
      await expect(row.locator('.catalog-ledger-access').first()).toContainText(language === 'es' ? 'Presupuesto local sin cuenta' : 'Local budgets need no account');
      await expect(row.locator('.catalog-ledger-launch')).toHaveCount(1);
      await row.locator('.catalog-help summary').click();
      const contact = row.locator('a[href^="mailto:admin@utilibre.org"]');
      await expect(contact).toBeVisible();
      await row.locator('.catalog-help summary').click();
    }
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('[data-catalog-id="bentopdf"] .catalog-quick-link[href$="ocr-pdf.html"]')).toHaveAttribute('href', `https://pdf.utility.test/${language === 'es' ? 'es/' : ''}ocr-pdf.html`);
    const first = await page.locator('.catalog-ledger-launch').first().boundingBox();
    expect(first).not.toBeNull();
    expect(first!.y + first!.height).toBeLessThan(page.viewportSize()!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('.donate-button')).toBeVisible();
    if (language === 'es') await expect(page.locator('h1')).toHaveText('¿Qué necesitás hacer?');
    await page.screenshot({ path: testInfo.outputPath(`toolbox-${language}.png`), fullPage: false });
    await page.goto(`/${language}/?view=all`);
    for (const id of ['libremdb']) {
      const row = page.locator(`[data-catalog-id="${id}"]`);
      await expect(row).toBeVisible();
      await expect(row.locator('.catalog-ledger-launch')).toHaveCount(0);
    }
    await page.goto(`/${language}/software`);
    await expect(page.getByRole('heading', { name: 'BentoPDF', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'RSS-Bridge', exact: true })).toBeVisible();
  }
  await mockConfig(page, { ...config, enabledServices: featuredConfig.enabledServices, listedServices: [] });
  await page.goto('/en/');
  await expect(catalogRows(page)).toHaveCount(2);
  await expect(catalogRows(page).nth(0)).toHaveAttribute('data-catalog-id', 'opentimestamps');
  await expect(catalogRows(page).nth(1)).toHaveAttribute('data-catalog-id', 'c2pa');
  await expect(page.locator('[data-catalog-id="yopass"]')).toHaveCount(0);
});

test('a new search clears previous category and access filters', async ({ page }) => {
  await mockConfig(page, featuredConfig);
  await page.goto('/es/');
  await expect(page.locator('.task-navigation a[aria-current="page"]')).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Explorar por tarea' }).getByRole('link', { name: /Búsqueda y lectura/ }).click();
  expect(new URL(page.url()).searchParams.get('group')).toBe('reading');
  const currentTasks = page.locator('.task-navigation a[aria-current="page"]');
  await expect(currentTasks).toHaveCount(1);
  await expect(currentTasks).toContainText('Búsqueda y lectura');
  await expect(page.locator('[data-catalog-id="freshrss"]')).toHaveCount(0);

  await page.getByRole('searchbox', { name: 'Buscar herramientas' }).fill('RSS');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page).toHaveURL(/q=RSS&view=all#catalog$/);
  expect(new URL(page.url()).searchParams.has('group')).toBe(false);
  await expect(page.locator('.task-navigation a[aria-current="page"]')).toHaveCount(0);
  await expect(catalogRows(page)).toHaveCount(1);
  await expect(page.locator('[data-catalog-id="freshrss"]')).toBeVisible();

  // Searching from an unrelated category must also find the same tool.
  await page.getByRole('navigation', { name: 'Explorar por tarea' }).getByRole('link', { name: /Documentos y archivos/ }).click();
  await expect(catalogRows(page)).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Buscar herramientas' }).fill('busqueda');
  await page.getByRole('searchbox', { name: 'Buscar herramientas' }).press('Enter');
  await expect(page).toHaveURL(/q=busqueda&view=all#catalog$/);
  await expect(catalogRows(page)).toHaveCount(1);
  await expect(page.locator('.catalog-ledger-row[data-catalog-id="searxng"]')).toContainText('Buscar en la web');
});

test('language links preserve homepage query state', async ({ page }) => {
  await mockConfig(page, featuredConfig);
  await page.goto('/en/?q=RSS');
  const spanish = languageNavigation(page, 'Choose language').getByRole('link', { name: 'ES', exact: true });
  await expect(spanish).toHaveAttribute('href', /\/es\/\?q=RSS$/);
  await spanish.click();
  await expect(page).toHaveURL(/\/es\/\?q=RSS$/);
  await expect(page.getByRole('searchbox', { name: 'Buscar herramientas' })).toHaveValue('RSS');
});

test('donation surfaces stay hidden without a configured support destination', async ({ page }) => {
  await mockConfig(page, { ...baseConfig, supportUrl: '' });

  await page.goto('/en/');
  await expect(page.getByRole('link', { name: 'Ways to support Utilibre' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Support', exact: true })).toHaveCount(0);
  await expect(page.locator('.main-nav a[href="/en/support"], .footer-links a[href="/en/support"]')).toHaveCount(0);
  await expect(page.getByText('Donations help cover hosting and maintenance.')).toHaveCount(0);

  await page.goto('/en/transparency');
  await expect(page.getByRole('heading', { level: 2, name: 'Funding and donations' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Visit the external support page' })).toHaveCount(0);

  for (const [path, heading, catalogPath] of [
    ['/en/support', 'Page not found', '/en/'],
    ['/es/apoyar', 'Página no encontrada', '/es/'],
    ['/es/support', 'Página no encontrada', '/es/'],
  ] as const) {
    const response = await page.goto(path);
    if (process.env.E2E_BASE_URL) expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole('link', { name: path.startsWith('/es/') ? 'Volver al catálogo' : 'Return to the catalog' }))
      .toHaveAttribute('href', catalogPath);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
  }
});

test('configured support destination is explicit and opens separately', async ({ page }) => {
  await mockConfig(page, { ...baseConfig, supportUrl: 'https://support.utility.test/' });

  await page.goto('/en/');
  await expect(page.getByRole('link', { name: 'Ways to support Utilibre' })).toHaveAttribute('href', '/en/support');
  await expect(page.locator('.donate-button[href="/en/support"]')).toHaveCount(1);
  await expect(page.locator('.footer-links a[href="/en/support"]')).toHaveCount(1);

  await page.goto('/en/support');
  const englishSupport = page.getByRole('link', { name: 'Donate via Liberapay' });
  await expect(englishSupport).toHaveAttribute('href', 'https://support.utility.test/');
  await expect(englishSupport).toHaveAttribute('target', '_blank');
  await expect(englishSupport).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(languageNavigation(page, 'Choose language').getByRole('link', { name: 'ES', exact: true }))
    .toHaveAttribute('href', '/es/apoyar');

  await page.goto('/es/apoyar');
  const spanishSupport = page.getByRole('link', { name: 'Donar mediante Liberapay' });
  await expect(spanishSupport).toHaveAttribute('href', 'https://support.utility.test/');
  await expect(spanishSupport).toHaveAttribute('target', '_blank');
  await expect(spanishSupport).toHaveAttribute('rel', 'noopener noreferrer');

  await page.goto('/en/transparency');
  await expect(page.getByRole('heading', { level: 2, name: 'Funding and donations' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Donate via Liberapay' }))
    .toHaveAttribute('href', 'https://support.utility.test/');
});

test('Liberapay donation links follow the portal language without changing the recipient', async ({ page }) => {
  await mockConfig(page, { ...baseConfig, supportUrl: 'https://liberapay.com/mycelibre/donate' });
  for (const [language, supportPath] of [['en', '/en/support'], ['es', '/es/apoyar']] as const) {
    await page.goto(supportPath);
    const link = page.locator('main a.button');
    await expect(link).toHaveAttribute('href', `https://${language}.liberapay.com/mycelibre/donate`);
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('mobile catalog keeps the complete-catalog action available without duplicating the active mode', async ({ page }) => {
  await mockConfig(page, featuredConfig);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/en/');

  const modes = page.locator('.catalog-views');
  await expect(modes.locator('a[aria-current="page"]')).toHaveText('Start here');
  const all = modes.getByRole('link', { name: 'All tasks' });
  await expect(all).toBeVisible();
  await all.click();
  await expect(page).toHaveURL(/\/en\/\?view=all#catalog$/);
  await expect(page.getByRole('heading', { level: 2, name: 'All tasks' })).toBeVisible();
  const rows = catalogRows(page);
  expect(await rows.count()).toBeGreaterThan(featuredIds.length);
  await expect(rows.locator('.catalog-ledger-launch')).toHaveCount(await rows.count());
  for (const link of await rows.locator('.catalog-ledger-launch').all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }
});

test('software inventory is grouped and uses descriptive source links', async ({ page }) => {
  await mockConfig(page, { ...featuredConfig, sourceCodeUrl: 'https://github.com/utility/project/tree/revision' });
  await page.goto('/en/software');

  const jump = page.getByRole('navigation', { name: 'Jump to a software group' });
  await expect(jump.getByRole('link')).toHaveCount(5);
  await expect(page.getByRole('heading', { level: 2, name: 'Hosted applications' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Browser assets' })).toBeVisible();
  const searx = page.getByRole('heading', { level: 3, name: 'SearXNG' }).locator('..');
  await expect(searx.getByRole('link', { name: 'Upstream source: SearXNG' })).toHaveAttribute('href', 'https://github.com/searxng/searxng');
  await expect(searx.getByRole('link', { name: 'Source for the local modification: SearXNG' })).toHaveAttribute('href', 'https://github.com/utility/project/tree/revision');

  const hostedHeading = page.getByRole('heading', { level: 2, name: 'Hosted applications' });
  await jump.getByRole('link', { name: 'Hosted applications' }).click();
  await expect(page).toHaveURL(/#software-hosted$/);
  await expect(hostedHeading).toBeFocused();
});

test('software spacing separates sources and groups at bilingual viewport sizes', async ({ page }) => {
  await mockConfig(page, { ...featuredConfig, sourceCodeUrl: 'https://github.com/utility/project/tree/revision' });
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const language of ['en', 'es']) {
      await page.goto(`/${language}/software`);
      // The shell can finish loading before its async runtime config renders
      // the software inventory. Fonts being ready does not prove DOM readiness.
      await expect(page.locator('.software-group').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const header = document.querySelector('.page-header')!.getBoundingClientRect();
        const action = document.querySelector('.software-actions')!.getBoundingClientRect();
        const groups = [...document.querySelectorAll('.software-group')];
        const separated = [...document.querySelectorAll('.software-sources')].every(sources => {
          const links = [...sources.querySelectorAll('a')].map(a => a.getBoundingClientRect());
          return links.every((link, i) => i === 0 || link.top >= links[i - 1]!.bottom || link.left - links[i - 1]!.right >= 16);
        });
        const groupGaps = groups.slice(1).map((group, i) => group.querySelector('h2')!.getBoundingClientRect().top - groups[i]!.querySelector('.software-list')!.getBoundingClientRect().bottom);
        return { overflow: document.documentElement.scrollWidth > innerWidth, separated, actionInsideHeader: action.bottom < header.bottom, groupGaps };
      });
      expect(layout.overflow).toBe(false);
      expect(layout.separated).toBe(true);
      expect(layout.actionInsideHeader).toBe(true);
      expect(layout.groupGaps.every(gap => gap >= 24 && gap <= 48)).toBe(true);
    }
  }
});

test('unknown and retired routes return a useful localized 404', async ({ page }) => {
  await mockConfig(page, featuredConfig);
  const missing = await page.goto('/en/definitely-not-a-page');
  if (process.env.E2E_BASE_URL) expect(missing?.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to the catalog' })).toHaveAttribute('href', '/en/');
  await expect(page.locator('.not-found-code')).toHaveText('404');
  await expect(page.locator('.not-found-aside')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse the guides' })).toHaveAttribute('href', '/en/guides');

  for (const removedPath of ['/en/tools/download-media', '/es/herramientas/descargar-contenido']) {
    await page.goto(removedPath);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(removedPath.startsWith('/es/') ? 'Página no encontrada' : 'Page not found');
    await expect(page.locator('[data-catalog-id="cobalt"]')).toHaveCount(0);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(page.getByRole('link', { name: 'Ver las guías' })).toHaveAttribute('href', '/es/guias');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.getByRole('link', { name: 'Volver al catálogo' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/es\/$/);
});

test('Field Ledger homepage has no horizontal overflow at 375px', async ({ page }) => {
  await mockConfig(page, featuredConfig);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/es/');
  expect(await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }))).toEqual({ client: 375, scroll: 375 });
});

test('private router never creates a user-controlled host redirect', async ({ page }) => {
  await page.goto('/en/tools/open-privately');
  await page.getByLabel('Supported public URL').fill('https://youtube.com.evil.example/watch?v=test');
  await page.getByRole('button', { name: 'Check URL' }).click();
  await expect(page.getByRole('status')).toContainText('unsupported');
  await expect(page.locator('.router-result a')).toHaveCount(0);
});

test('configured Redlib appears across the portal and routes only to its fixed host', async ({ page }) => {
  await page.route('**/_portal/config', async (route) => route.fulfill({
    json: {
      projectName: 'Public utility', projectTagline: '', projectTaglineEn: '', projectTaglineEs: '',
      sourceCodeUrl: '', supportUrl: '', contactUrl: '', publicSearchUrl: 'https://search.utility.test/',
      publicRedditUrl: 'https://reddit.utility.test/redlib/',
      enabledServices: ['searxng', 'redlib'], defaultLanguage: 'en',
    },
  }));
  await page.route('**/_portal/status', async route => {
    const checkedAt = new Date().toISOString();
    const receipt = checkedAt.replace(/\.\d{3}Z$/, 'Z');
    await route.fulfill({ json: { checkedAt, services: [{ id: 'redlib', status: 'operational', checkedAt: receipt }] } });
  });

  await page.goto('/en/?view=all');
  const homeRow = page.locator('.catalog-ledger-row[data-catalog-id="redlib"]');
  await expect(homeRow).toContainText('SERVER');
  await expect(homeRow.getByRole('link', { name: 'Read Reddit: Read Reddit · Redlib' })).toHaveAttribute('href', 'https://reddit.utility.test/redlib/');

  await page.goto('/en/status');
  const statusItem = page.getByRole('heading', { name: 'Read Reddit · Redlib', exact: true }).locator('..');
  await expect(statusItem).toContainText('Operational');

  await page.goto('/en/tools/open-privately');
  await page.getByLabel('Supported public URL').fill('https://old.reddit.com/r/privacy/comments/abc/a-title?sort=top&t=week&context=3&redirect=https://evil.example');
  await page.getByRole('button', { name: 'Check URL' }).click();
  const destination = page.getByRole('link', { name: 'Continue to Redlib', exact: false });
  await expect(destination).toHaveAttribute('href', 'https://reddit.utility.test/redlib/r/privacy/comments/abc/a-title?sort=top&t=week&context=3&redirect=https://evil.example');
  expect(new URL((await destination.getAttribute('href'))!).host).toBe('reddit.utility.test');

  await page.goto('/es/privacidad');
  await expect(page.getByText('La interfaz de Redlib está solo en inglés.', { exact: false })).toBeVisible();
});

test('only retained Utilibre services appear when stale service IDs are still configured', async ({ page }) => {
  const services = [
    { key: 'publicSearchUrl', id: 'searxng', en: 'Search the web · SearXNG', es: 'Buscar en la web · SearXNG', url: 'https://search.utility.test/' },
    { key: 'publicRedditUrl', id: 'redlib', en: 'Read Reddit · Redlib', es: 'Leer Reddit · Redlib', url: 'https://reddit.utility.test/' },
    { key: 'publicRssUrl', id: 'freshrss', en: 'Read your feeds · FreshRSS', es: 'Leer tus fuentes RSS · FreshRSS', url: 'https://rss.utility.test/' },
    { key: 'publicPasteUrl', id: 'privatebin', en: 'Share encrypted text and files · PrivateBin', es: 'Compartir texto y archivos cifrados · PrivateBin', url: 'https://paste.utility.test/' },
  ] as const;
  const serviceUrls = Object.fromEntries(services.map((service) => [service.key, service.url]));
  const removedIds = ['cobalt', 'ntfy', 'bentopdf', 'vert', 'omnitools', 'ittools', 'swagger-editor', 'healthchecks', 'pairdrop', 'rsshub', 'wakapi'];

  await page.route('**/_portal/config', async (route) => route.fulfill({
    json: {
      projectName: 'Public utility', projectTagline: '', projectTaglineEn: '', projectTaglineEs: '',
      sourceCodeUrl: '', supportUrl: '', contactUrl: '', ...serviceUrls,
      enabledServices: [...services.map((service) => service.id), ...removedIds], defaultLanguage: 'en',
    },
  }));
  await page.route('**/_portal/status', async route => {
    const checkedAt = new Date().toISOString();
    await route.fulfill({ json: {
      checkedAt, services: services.map(service => ({ id: service.id, status: 'operational', checkedAt })),
    } });
  });

  for (const language of ['en', 'es'] as const) {
    await page.goto(`/${language}/?view=all`);
    for (const service of services) {
      const row = page.locator(`.catalog-ledger-row[data-catalog-id="${service.id}"]`);
      await expect(row, `${service.id} should be visible in ${language}`).toBeVisible();
      await expect(row.getByRole('heading', { name: service[language], exact: true })).toBeVisible();
      await expect(row.locator('.catalog-ledger-launch')).toHaveAttribute('href', service.url);
    }
    await expect(page.locator('[data-catalog-id="freshrss"] .catalog-ledger-access')).toContainText(language === 'es'
      ? 'Solo cuentas existentes; no se reciben solicitudes nuevas'
      : 'Existing accounts only; new access requests are closed');
    for (const id of removedIds) await expect(page.locator(`[data-catalog-id="${id}"]`)).toHaveCount(0);
  }

  await page.goto('/en/status');
  await expect(page.getByRole('heading', { name: 'Search the web · SearXNG', exact: true }).locator('..')).toContainText('Operational');
  await expect(page.getByRole('heading', { name: 'Read your feeds · FreshRSS', exact: true }).locator('..')).toContainText('Operational');
});

test('withdrawn Whisper disappears from bilingual discovery, software and status', async ({ page }) => {
  await mockConfig(page, {
    ...featuredConfig,
    publicTranscribeUrl: 'https://transcribe.utility.test/',
    listedServices: [],
  });
  await page.route('**/_portal/status', async (route) => route.fulfill({
    json: { checkedAt: new Date().toISOString(), services: [{ id: 'searxng', status: 'operational', checkedAt: new Date().toISOString() }, { id: 'whisper-web', status: 'operational', checkedAt: new Date().toISOString() }] },
  }));
  for (const language of ['en', 'es'] as const) {
    await page.goto(`/${language}/?view=all`);
    await expect(page.locator('[data-catalog-id="searxng"]')).toBeVisible();
    await expect(page.locator('[data-catalog-id="whisper-web"]')).toHaveCount(0);
    await page.goto(`/${language}/software`);
    await expect(page.getByRole('heading', { name: 'SearXNG', exact: true })).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/Whisper/i);
    await page.goto(language === 'es' ? '/es/estado' : '/en/status');
    await expect(page.locator('.status-item')).toHaveCount(featuredIds.length);
    await expect(page.locator('main')).not.toContainText(/Whisper/i);
    await expect(page.locator('main a[href*="transcribe."]')).toHaveCount(0);
  }
});

test('software inventory credits only retained Utilibre services and their data stores bilingually', async ({ page }) => {
  const deployedProjects = {
    SearXNG: { facts: '2026.10.7-6671d89be · AGPL-3.0-or-later', source: 'https://github.com/searxng/searxng' },
    Redlib: { facts: 'polak14 29f1835 + Utilibre privacy, provenance and dependency fixes · AGPL-3.0-only', source: 'https://github.com/polak14/redlib/tree/29f18352cf54be4ffe579f773552acd0c45cdd08' },
    Anubis: { facts: '1.27.0 · MIT', source: 'https://github.com/TecharoHQ/anubis/tree/v1.27.0' },
    FreshRSS: { facts: '1.30.4 · AGPL-3.0-only', source: 'https://github.com/FreshRSS/FreshRSS/tree/08f97bd497ace733c151ea1c709d85cd5b65cc53' },
    PrivateBin: { facts: '2.1.1 · Zlib', source: 'https://github.com/PrivateBin/PrivateBin' },
    RSSHub: { facts: '40aca954 · AGPL-3.0-only', source: 'https://github.com/DIYgod/RSSHub/tree/40aca9548e99eefd519ff7abbb937560fc037c95' },
    PostgreSQL: { facts: '17.11-alpine · PostgreSQL License', source: 'https://github.com/postgres/postgres' },
    Valkey: { facts: '9.1.1-alpine · BSD-3-Clause', source: 'https://github.com/valkey-io/valkey/tree/9.1.1' },
  } as const;

  for (const language of ['en', 'es'] as const) {
    await page.goto(`/${language}/software`);
    for (const [project, expected] of Object.entries(deployedProjects)) {
      const item = page.getByRole('heading', { name: project, exact: true }).locator('..');
      await expect(item).toContainText(expected.facts);
      if (project === 'FreshRSS' || project === 'RSSHub') await expect(item).not.toContainText(language === 'es' ? 'alcance de versiones sin confirmar' : 'version scope unconfirmed');
      const sourceLabel = language === 'es' ? `Código fuente del proyecto original: ${project}` : `Upstream source: ${project}`;
      const source = item.getByRole('link', { name: sourceLabel, exact: true });
      await expect(source).toHaveAttribute('href', expected.source);
      await expect(source).toHaveAttribute('target', '_blank');
      await expect(source).toHaveAttribute('rel', 'noopener noreferrer');
    }
    for (const removed of ['Cobalt API', 'BentoPDF', 'VERT', 'OmniTools', 'Healthchecks', 'PairDrop', 'Wakapi']) {
      await expect(page.getByRole('heading', { name: removed, exact: true })).toHaveCount(0);
    }
  }
});

test('status page does not invent degradation when observations are missing or malformed', async ({ page }) => {
  await page.route('**/_portal/config', async (route) => route.fulfill({
    json: {
      projectName: 'Public utility', projectTagline: '', projectTaglineEn: '', projectTaglineEs: '',
      sourceCodeUrl: '', supportUrl: '', contactUrl: '',
      publicSearchUrl: 'https://search.utility.test/', publicRedditUrl: 'https://reddit.utility.test/',
      enabledServices: ['searxng', 'redlib'], defaultLanguage: 'en',
    },
  }));
  await page.route('**/_portal/status', async (route) => route.fulfill({
    json: {
      checkedAt: 'not-a-date',
      services: [{ id: 'searxng', status: 'definitely-fine' }, { id: 42, status: 'operational' }],
    },
  }));

  await page.goto('/en/status');
  await expect(page.getByRole('heading', { name: 'Search the web · SearXNG', exact: true }).locator('..')).toContainText('Not checked');
  await expect(page.getByRole('heading', { name: 'Read Reddit · Redlib', exact: true }).locator('..')).toContainText('Not checked');
  await expect(page.getByRole('status')).toContainText('The status check failed');
  await expect(page.locator('.status-method')).not.toHaveAttribute('open');
  await expect(page.locator('.page-header')).not.toContainText('TCP');
  await page.getByText('What do these checks cover?', { exact: true }).click();
  await expect(page.locator('.status-method')).toContainText('TCP-listener');
  expect(await page.getByRole('status').evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('.status-list')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
});

test('software page links the published repository license and notices bilingually', async ({ page }) => {
  const expectations = {
    en: {
      path: '/en/software',
      heading: 'License text and third-party notices',
      license: 'Read the AGPL-3.0-or-later license (LICENSE)',
      notices: 'Read the third-party notices (THIRD_PARTY_NOTICES)',
    },
    es: {
      path: '/es/software',
      heading: 'Texto de la licencia y avisos de terceros',
      license: 'Leer la licencia AGPL-3.0-or-later (LICENSE)',
      notices: 'Leer los avisos de software de terceros (THIRD_PARTY_NOTICES)',
    },
  } as const;

  for (const language of ['en', 'es'] as const) {
    const expected = expectations[language];
    await page.goto(expected.path);
    const section = page.getByRole('heading', { level: 2, name: expected.heading }).locator('..');
    const license = section.getByRole('link', { name: expected.license });
    const notices = section.getByRole('link', { name: expected.notices });
    await expect(section).toBeVisible();
    await expect(license).toBeVisible();
    await expect(notices).toBeVisible();
    await expect(license).toHaveAttribute('href', '/legal/LICENSE.txt');
    await expect(notices).toHaveAttribute('href', '/legal/THIRD_PARTY_NOTICES.txt');
    await expect(license).not.toHaveAttribute('target', '_blank');
    await expect(notices).not.toHaveAttribute('target', '_blank');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  }
});

test('all public pages render in both languages without missing strings', async ({ page }) => {
  const paths = [
    ['', ''], ['services', 'servicios'], ['tools', 'herramientas'], ['about', 'acerca'],
    ['transparency', 'transparencia'], ['privacy', 'privacidad'], ['acceptable-use', 'uso-aceptable'],
    ['status', 'estado'], ['software', 'software'],
    ['privacy-labels', 'etiquetas-privacidad'],
  ];
  for (const [enPath, esPath] of paths) {
    for (const [language, path] of [['en', enPath], ['es', esPath]] as const) {
      await page.goto(`/${language}/${path}`);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('body')).not.toContainText(/\b(undefined|null)\b/);
      await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /\S/);
    }
  }
});

test('transparency page discloses AI assistance equally in English and Spanish', async ({ page }) => {
  await page.goto('/en/transparency');
  await expect(page.getByRole('heading', { level: 2, name: 'How this version was developed' })).toBeVisible();
  await expect(page.getByText(/developed with extensive assistance from OpenAI Codex/)).toBeVisible();
  await page.goto('/es/transparencia');
  await expect(page.getByRole('heading', { level: 2, name: 'Cómo se desarrolló esta versión' })).toBeVisible();
  await expect(page.getByText(/se desarrolló con amplia asistencia de OpenAI Codex/)).toBeVisible();
  await expect(page.locator('.architecture-diagram')).toBeVisible();
  expect(await page.locator('.architecture-diagram').evaluate((diagram) => diagram.scrollWidth <= diagram.clientWidth)).toBe(true);
});

test('every portal integration route is bilingual, labelled, and mobile-safe', async ({ page }) => {
  await mockConfig(page, { ...featuredConfig, publicRedditUrl: 'https://reddit.utility.test/', enabledServices: [...featuredConfig.enabledServices, 'redlib'] });
  const entries = catalog.filter((entry) => entry.slug);
  for (const language of ['en', 'es'] as const) {
    for (const entry of entries) {
      await page.goto(toolPath(entry.id, language));
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(localized(entry.name, language));
      await expect(page.locator('meta[name=description]')).toHaveAttribute('content', localized(entry.description, language));
      await expect(page.locator('body')).not.toContainText(/\b(undefined|null)\b/);
      const controls = page.locator('input, select, textarea');
      for (let index = 0; index < await controls.count(); index += 1) {
        const control = controls.nth(index);
        const id = await control.getAttribute('id');
        const aria = await control.getAttribute('aria-label');
        const labels = id ? await page.locator(`label[for="${id}"]`).count() : 0;
        expect(labels + (aria ? 1 : 0), `${entry.id}/${language} missing a control label`).toBeGreaterThan(0);
      }
      const status = page.getByRole('status');
      if (await status.count()) await expect(status).toHaveAttribute('aria-live', 'polite');
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), `${entry.id}/${language} overflowed`).toBe(false);
    }
  }
});

test('representative validation errors are translated into Spanish', async ({ page }) => {
  await mockConfig(page, { ...baseConfig, publicRedditUrl: 'https://reddit.utility.test/', enabledServices: ['redlib'] });
  await page.goto('/es/herramientas/abrir-con-privacidad');
  await page.getByLabel('URL pública compatible').fill('no es una URL');
  await page.getByRole('button', { name: 'Revisar URL' }).click();
  await expect(page.getByRole('status')).toContainText('URL HTTP(S) válida');
});

test('keyboard focus, semantic labels, reduced motion, and optional links are accessible', async ({ page }) => {
  await mockConfig(page, { ...baseConfig, publicRedditUrl: 'https://reddit.utility.test/', enabledServices: ['redlib'] });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/tools/open-privately');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  const theme = page.locator('.theme-toggle');
  await expect(theme).toHaveAttribute('aria-label', 'Change color theme: System theme');
  await theme.click();
  await expect(theme).toHaveAttribute('aria-label', 'Change color theme: Light theme');
  const inputs = page.locator('input, select, textarea');
  for (let index = 0; index < await inputs.count(); index += 1) {
    const input = inputs.nth(index);
    const id = await input.getAttribute('id');
    const aria = await input.getAttribute('aria-label');
    const labels = id ? await page.locator(`label[for="${id}"]`).count() : 0;
    expect(labels + (aria ? 1 : 0)).toBeGreaterThan(0);
  }
  await expect(page.getByRole('status')).toHaveAttribute('aria-live', 'polite');
  const motion = await page.locator('.button').evaluate((item) => getComputedStyle(item).transitionDuration);
  expect(Number.parseFloat(motion)).toBeLessThanOrEqual(0.001);
  await page.goto('/en/support');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Support', exact: true })).toHaveCount(0);
});

test('skip-link activation is retained while public configuration is still loading', async ({ page }) => {
  let releaseConfig!: () => void;
  let observeConfigRequest!: () => void;
  const configGate = new Promise<void>((resolve) => { releaseConfig = resolve; });
  const configRequested = new Promise<void>((resolve) => { observeConfigRequest = resolve; });

  await page.route('**/_portal/config', async (route) => {
    observeConfigRequest();
    await configGate;
    await route.continue();
  });

  const navigation = page.goto('/en/tools/open-privately');
  await configRequested;
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  releaseConfig();
  await navigation;
  await expect(page.locator('#main-content')).toBeFocused();
});

test('both verification shortcuts appear in the opening viewport and leave room for filtered results', async ({ page }) => {
  for (const language of ['en', 'es']) {
    await page.goto('/' + language + '/');
    const actions = page.locator('#verify-files a');
    await expect(actions).toHaveCount(2);
    for (const [index, path] of [`/ots/${language}.html`, `/credentials/?lang=${language}`].entries()) {
      const shortcut = actions.nth(index);
      await expect(shortcut).toBeInViewport({ ratio: 1 });
      await expect(shortcut).toHaveAttribute('href', path);
      await expect(shortcut).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(shortcut).toHaveAttribute('target', '_blank');
    }
    await page.locator('#catalog-query').fill('OpenTimestamps');
    await expect(actions).toHaveCount(0);
    await expect(page.locator('[data-catalog-id="opentimestamps"] a.catalog-ledger-launch')).toBeVisible();
  }
});

test('view-only services stay closed while guest and local tasks still open', async ({ page }) => {
  const retired = ['bytestash', 'candlr', 'linkding', 'opengist', 'projects', 'trip', 'penpot', 'reactive-resume', 'grist', 'wakapi', 'kitchenowl', 'donetick'];
  const active = ['actual', 'rallly', 'vikunja', 'wishlist'] as const;
  const all = [...retired, ...active];
  await mockConfig(page, {
    ...baseConfig, listedServices: all, enabledServices: all,
    publicCandlrUrl: 'https://candlr.utility.test/', publicProjectsUrl: 'https://projects.utility.test/',
    publicTripUrl: 'https://trip.utility.test/', publicBookmarksUrl: 'https://bookmarks.utility.test/',
    publicSnippetsUrl: 'https://snippets.utility.test/', publicSnippetLibraryUrl: 'https://library.utility.test/',
    publicDesignUrl: 'https://design.utility.test/', publicResumeUrl: 'https://cv.utility.test/',
    publicBudgetUrl: 'https://actual.utility.test/', publicPollUrl: 'https://rallly.utility.test/',
    publicTasksUrl: 'https://vikunja.utility.test/', publicWishlistUrl: 'https://wishlist.utility.test/',
  });
  for (const language of ['en', 'es']) {
    await page.goto(`/${language}/?view=all`);
    for (const id of retired) {
      const row = page.locator(`[data-catalog-id="${id}"]`);
      await expect(row.locator('.catalog-ledger-launch, a[href^="mailto:"], a.catalog-save[href$="utilibre"]')).toHaveCount(0);
      await expect(row.locator('.catalog-ledger-description')).toContainText('admin@utilibre.org');
      await expect(row).not.toContainText(language === 'es' ? 'Todavía no disponible' : 'Not open yet');
      await expect(row.locator('.catalog-ledger-access').first())
        .toContainText(language === 'es' ? 'Servicio retirado' : 'Service retired');
    }
    const labels = language === 'es'
      ? { actual: 'Presupuesto local', rallly: 'Votar', vikunja: 'editar tareas', wishlist: 'reservar regalos' }
      : { actual: 'Local budgets', rallly: 'Vote', vikunja: 'edit tasks', wishlist: 'claim gifts' };
    for (const id of active) {
      const row = page.locator(`[data-catalog-id="${id}"]`);
      const path = id === 'rallly' ? `utilibre-language?lang=${language}` : '';
      await expect(row.locator('.catalog-ledger-launch')).toHaveAttribute('href', `https://${id}.utility.test/${path}`);
      await expect(row.locator('.catalog-ledger-launch')).toHaveAccessibleName(language === 'es' ? /^Abrir:/ : /^Open:/);
      await expect(row.locator('.catalog-ledger-access').first()).toContainText(labels[id]);
    }
  }
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'Interactive catalogue' : 'Server-rendered catalogue', () => {
    test.use({ javaScriptEnabled });
    for (const path of ['/en/', '/es/', '/en/services', '/es/servicios', '/en/tools', '/es/herramientas']) {
      test(path + ' keeps the catalogue actions in reach on narrow screens', async ({ page }, info) => {
        if (javaScriptEnabled) await mockConfig(page, featuredConfig);
        await page.setViewportSize({ width: 320, height: 800 });
        await page.goto(javaScriptEnabled ? path : info.config.metadata.ssrUrl + path);
        const actions = catalogRows(page).locator('.catalog-ledger-launch');
        await expect(actions.first()).toBeVisible();
        // With scripts off, Firefox can leave the page's fonts.ready promise pending.
        await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe('loaded');
        const help = catalogRows(page).locator('.catalog-help summary').first();
        await help.focus();
        await page.keyboard.press('Enter');
        await expect(catalogRows(page).locator('.catalog-help').first()).toHaveAttribute('open', '');
        for (const [width, scale] of [[320, '100%'], [320, '200%'], [640, '200%']] as const) {
          await page.setViewportSize({ width, height: 800 });
          await page.evaluate(size => { document.documentElement.style.fontSize = size; }, scale);
          const layout = await actions.evaluateAll(links => {
            const root = document.documentElement;
            return {
              overflow: root.scrollWidth - root.clientWidth,
              outside: links.filter(link => {
                const box = link.getBoundingClientRect();
                return box.left < 0 || box.right > root.clientWidth + 1;
              }).length,
            };
          });
          expect(layout, width + 'px at ' + scale).toEqual({ overflow: 0, outside: 0 });
        }
      });
    }
  });
}
