// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';

const editions = {
  en: { path: '/en/select', title: 'Utilibre Select', status: 'We have no current recommendations.',
    purpose: 'Why do this if the list stays empty?', tip: 'Try a made-up document first.',
    limit: 'Privacy takes a separate check.', ratio: '4.499922…', rounded: '4.50', detail: 'Even cookieless analytics' },
  es: { path: '/es/seleccion', title: 'La selección de Utilibre', status: 'Por ahora no tenemos recomendaciones.',
    purpose: '¿De qué sirve todo esto si la lista queda vacía?', tip: 'Empezá con un documento inventado.',
    limit: 'La privacidad se comprueba aparte.', ratio: '4,499922…', rounded: '4,50', detail: 'Incluso la analítica sin cookies' },
};
const languages = ['en', 'es'] as const;

async function observe(page: Page, origin: string) {
  const unexpected: string[] = [];
  await page.context().route('**/*', route => {
    const req = route.request();
    if (new URL(req.url()).origin === origin && req.method() === 'GET') return route.continue();
    unexpected.push(req.resourceType());
    return route.abort();
  });
  page.on('websocket', () => unexpected.push('socket'));
  return unexpected;
}

async function checkEdition(page: Page, lang: keyof typeof editions) {
  const copy = editions[lang];
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page).toHaveTitle(copy.title + ' | Utilibre');
  await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content',
    lang === 'es' ? /qué podés comprobar por tu cuenta/ : /what you can verify yourself/);
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText(copy.title);
  await expect(page.locator('.select-status strong')).toHaveText(copy.status);
  await expect(page.locator('.select-purpose h2')).toHaveText(copy.purpose);
  for (const text of [copy.tip, copy.limit, copy.ratio, copy.rounded]) {
    await expect(page.locator('main')).toContainText(text);
  }
  await expect(page.locator('.select-purpose')).toBeVisible();
  await expect(page.locator('.select-example')).toBeVisible();
  await expect(page.locator('.select-method details')).toHaveCount(10);
  await expect(page.locator('main article, .select-category, main details[open]')).toHaveCount(0);
  await expect(page.locator('main a')).toHaveAttribute('href', 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html');
  await expect(page.locator('main a')).toHaveAttribute('rel', /noreferrer/);
  await expect(page.locator('head meta[name=robots]')).toHaveAttribute('content', 'noindex,nofollow');
  await expect(page.locator('head link[rel=canonical]')).toHaveAttribute('href', 'https://utilibre.org' + copy.path);
  await expect(page.locator('head link[rel~=me], head meta[name="fediverse:creator"], head link[rel^="site.standard."], head link[type="application/atom+xml"], [data-page-copy], #public-structured-data')).toHaveCount(0);
  expect(await page.locator('main h1, main h2, main h3').evaluateAll(nodes => nodes.map(n => n.tagName))).toEqual(['H1', 'H2', 'H2', 'H2', 'H2']);
}

for (const javaScriptEnabled of [false, true]) {
  test.describe(javaScriptEnabled ? 'interactive' : 'without scripts', () => {
    test.use({ javaScriptEnabled, serviceWorkers: 'block' });
    for (const lang of languages) {
      test(lang + ' has a readable initial response and native keyboard disclosures', async ({ page, context }, info) => {
        const origin: string = info.config.metadata.ssrUrl;
        const unexpected = await observe(page, origin);
        const response = await page.goto(origin + editions[lang].path);
        expect(response?.status()).toBe(200);
        const headers = response!.headers();
        expect(headers['x-robots-tag']).toBe('noindex, nofollow');
        expect(headers['referrer-policy']).toBe('no-referrer');
        expect(headers['content-security-policy']).toContain("connect-src 'self'");
        expect(headers['set-cookie']).toBeUndefined();
        const raw = await response!.text();
        for (const text of [editions[lang].purpose, editions[lang].tip, editions[lang].ratio]) expect(raw.split(text)).toHaveLength(2);
        if (javaScriptEnabled) await expect(page.locator('.theme-toggle')).toBeVisible();
        await checkEdition(page, lang);
        if (javaScriptEnabled) {
          await page.locator('.skip-link').focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('#main-content')).toBeFocused();
        }
        const detail = page.locator('.select-method details').nth(2);
        await detail.locator('summary').focus();
        await page.keyboard.press('Enter');
        await expect(detail.locator('p')).toBeVisible();
        await expect(detail.locator('p')).toContainText(editions[lang].detail);
        await expect(detail.locator('summary')).toBeFocused();
        await page.keyboard.press('Space');
        await expect(detail.locator('p')).toBeHidden();
        expect(await context.cookies()).toHaveLength(0);
        expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
        const next = lang === 'es' ? 'en' : 'es';
        const switcher = page.locator('.language-switch a[lang="' + next + '"]');
        if (javaScriptEnabled) await switcher.click();
        else {
          await switcher.focus();
          await expect(switcher).toBeFocused();
          await page.keyboard.press('Enter');
        }
        await expect(page).toHaveURL(origin + editions[next].path);
        await checkEdition(page, next);
        expect(unexpected).toEqual([]);
      });
    }
  });
}

test('language, history and reload reconcile the page without stale publication metadata', async ({ page }, info) => {
  const origin: string = info.config.metadata.ssrUrl;
  const unexpected = await observe(page, origin);
  await page.goto(origin + '/en/guides/private-photo');
  await expect(page.locator('[data-page-copy]')).toBeVisible();
  await expect(page.locator('head meta[name="fediverse:creator"]')).toHaveCount(1);
  // There is deliberately no public navigation entry for this page.
  await page.evaluate(path => {
    const link = document.createElement('a');
    link.href = path;
    document.body.append(link);
    link.click();
    link.remove();
  }, editions.en.path);
  await checkEdition(page, 'en');
  await page.locator('.language-switch a[lang="es"]').click();
  await checkEdition(page, 'es');
  await page.goBack();
  await checkEdition(page, 'en');
  await page.goBack();
  await expect(page.locator('[data-page-copy]')).toHaveCount(1);
  await expect(page.locator('head link[rel="site.standard.document"]')).toHaveCount(1);
  await page.goForward();
  await checkEdition(page, 'en');
  await page.goForward();
  await checkEdition(page, 'es');
  await page.reload();
  await expect(page.locator('.theme-toggle')).toBeVisible();
  await checkEdition(page, 'es');
  expect(unexpected).toEqual([]);
});

test('both editions reflow at small widths and double text size', async ({ page }, info) => {
  const origin: string = info.config.metadata.ssrUrl;
  const unexpected = await observe(page, origin);
  for (const lang of languages) {
    await page.goto(origin + editions[lang].path);
    await expect(page.locator('.theme-toggle')).toBeVisible();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      for (const size of [100, 200]) {
        await page.evaluate(percent => {
          document.documentElement.style.fontSize = percent + '%';
          document.documentElement.dataset.theme = percent === 100 ? 'light' : 'dark';
        }, size);
        await page.evaluate(() => document.fonts.ready);
        const main = page.locator('main');
        const status = main.locator('.select-status');
        if (size === 100) await expect(status).toBeInViewport();
        await main.locator('summary').last().click();
        const contrast = await main.evaluate(root => {
          function luminance(rgb: string) {
            const linear = rgb.match(/\d+/g)!.map(n => Number(n) / 255)
              .map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
            return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
          }
          const paper = luminance(getComputedStyle(document.body).backgroundColor);
          return Math.min(...[...root.querySelectorAll('h1,h2,p,strong,a,summary,figcaption,.select-kicker')]
            .map(el => luminance(getComputedStyle(el).color))
            .map(ink => (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05)));
        });
        expect(contrast).toBeGreaterThanOrEqual(4.5);
        const failing = await main.evaluate(root =>
          [...root.querySelectorAll('h1,h2,p,summary,a,figcaption')].filter(el => {
            const box = el.getBoundingClientRect();
            return box.width && (box.left < -1 || box.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1);
          }).map(el => el.tagName));
        expect(failing, lang + ' ' + width + ' ' + size).toEqual([]);
        await main.locator('summary').last().click();
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      }
    }
  }
  expect(unexpected).toEqual([]);
});

test('discovery files omit both preview routes', async ({ request }, info) => {
  for (const path of ['/sitemap.xml', '/en/atom.xml', '/es/atom.xml']) {
    const response = await request.get(info.config.metadata.ssrUrl + path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    const text = await response.text();
    for (const lang of languages) expect(text).not.toContain(editions[lang].path);
  }
});
