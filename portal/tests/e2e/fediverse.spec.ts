// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';

const profile = 'https://mastodon.social/@utilibre';
const bluesky = 'https://bsky.app/profile/utilibre.org';
const guide = '/en/guides/private-photo';
const task = '/es/quitar-metadatos-foto';
const collection = '/es/colecciones/proteger-antes-de-compartir';
const sample = 'fictional-share-293';
const proof = 'head link[rel~="me"][href="' + profile + '"]';
const creator = 'head meta[name="fediverse:creator"],head meta[property="fediverse:creator"]';

async function observe(page: Page, origin: string) {
  const outside: string[] = [];
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    outside.push(url.hostname);
    return route.abort();
  });
  return outside;
}

async function state(page: Page, verification: boolean, credit: boolean) {
  await expect(page.locator(proof)).toHaveCount(Number(verification));
  await expect(page.locator(creator)).toHaveCount(Number(credit));
  if (credit) await expect(page.locator(creator)).toHaveAttribute('content', '@utilibre@mastodon.social');
  const es = await page.locator('html').getAttribute('lang') === 'es';
  for (const [name, url] of [['Mastodon', profile], ['Bluesky', bluesky]] as const) {
    const footer = page.locator('footer a[href="' + url + '"]');
    await expect(footer).toHaveCount(1);
    await expect(footer).toHaveText(name);
    await expect(footer).toHaveAttribute('referrerpolicy', 'no-referrer');
    await expect(footer).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(footer).toHaveAttribute('target', '_blank');
    await expect(footer).toHaveAccessibleName((es ? 'Utilibre en ' : 'Utilibre on ') + name);
  }
  await expect(page.locator('link[rel=preconnect],link[rel=dns-prefetch],link[href*="bsky.app"],[src*="mastodon.social"],[src*="bsky.app"]')).toHaveCount(0);
  const url = new URL(page.url());
  const home = !url.search && ['/', '/en/', '/es/'].includes(url.pathname);
  const key = !url.search && (url.pathname === guide ? '3n5m47s2mbila'
    : url.pathname === '/es/guias/foto-privada' ? '3n5m47s2mbjla' : '');
  const metadata = page.locator('head link[rel^="site.standard."]');
  await expect(metadata).toHaveCount(Number(Boolean(home || key)));
  if (home || key) {
    const rel = home ? 'site.standard.publication' : 'site.standard.document';
    await expect(metadata).toHaveAttribute('rel', rel);
    await expect(metadata).toHaveAttribute('href', 'at://did:plc:ow2fsfayibo46qkav44yplfl/' + rel + '/' + (key || '3n5m47s2mbhla'));
  }
  const profiles = await page.locator('#public-structured-data').evaluateAll(nodes =>
    nodes.flatMap(node => JSON.parse(node.textContent!)['@graph'])
      .filter(item => item['@type'] === 'Organization').map(item => item.sameAs));
  expect(profiles).toEqual(home ? [[profile, bluesky]] : []);
}

// Use ordinary same-origin clicks to reach routes without a direct editorial
// cross-link. The application's own click handler and history do the navigation.
async function navigate(page: Page, ...paths: string[]) {
  await page.evaluate(destinations => {
    for (const href of destinations) {
      const link = document.createElement('a');
      link.href = href;
      document.body.append(link);
      link.click();
      link.remove();
    }
  }, paths);
  await expect.poll(() => page.evaluate(() => location.pathname + location.search + location.hash)).toBe(paths.at(-1));
}

test('credit follows the current publication across language changes, filters and history', async ({ page }, info) => {
  const origin: string = info.config.metadata.ssrUrl;
  const outside = await observe(page, origin);
  await page.goto(origin + guide);
  await expect(page.locator('.site-header')).toHaveAttribute('data-interactive', 'true');
  await state(page, true, true);
  await page.evaluate(() => {
    for (const selector of ['link[rel=me]', 'meta[name="fediverse:creator"]']) {
      document.head.append(document.querySelector(selector)!.cloneNode());
    }
    const other = document.createElement('link');
    other.rel = 'me'; other.href = '/another-identity'; document.head.append(other);
  });
  await page.locator('.language-switch a[lang="es"]').click();
  await expect(page).toHaveURL(origin + '/es/guias/foto-privada');
  await state(page, true, true);
  await expect(page.locator('head link[href="/another-identity"]')).toHaveCount(1);
  await expect(page.locator('[data-page-copy]')).toHaveCount(1);
  await page.locator('main a[href="/es/guias"]').last().click();
  await state(page, true, false);
  await navigate(page, task);
  await state(page, true, true);
  await expect(page.locator('[data-page-copy="task"]')).toHaveCount(1);
  await navigate(page, collection);
  await expect(page.locator('[data-page-copy="collection"]')).toHaveCount(1);
  await page.locator('main a[href^="/es/mi-utilibre#"]').first().click();
  await state(page, false, false);
  await expect(page.locator('[data-page-copy]')).toHaveCount(0);
  await page.goBack();
  await state(page, true, true);
  await page.goForward();
  await state(page, false, false);
  await navigate(page, guide, '/en/abuse');
  await state(page, true, false);
  await navigate(page, '/en/unknown-page');
  await state(page, false, false);
  await page.goto(origin + '/en/');
  await state(page, true, false);
  await page.locator('.catalog-views a[href*="view=all"]').click();
  await state(page, false, false);
  await page.goBack();
  await state(page, true, false);
  await navigate(page, guide);
  await state(page, true, true);
  await page.waitForLoadState('networkidle');
  expect(outside).toEqual([]);
});

test('only explicit copy writes clean links and denied access offers keyboard selection', async ({ page }, info) => {
  const origin: string = info.config.metadata.ssrUrl;
  const outside = await observe(page, origin);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (url: string) => {
        if (document.body.dataset.deny) throw new Error('test refusal');
        document.body.dataset.copied = url;
      },
    } });
  });
  for (const path of [guide, task, collection]) {
    const es = path.startsWith('/es/');
    await page.goto(origin + path + '?q=' + sample + '#' + sample);
    await state(page, false, false);
    const copy = page.locator('[data-page-copy]');
    await expect(copy).toHaveCount(1);
    await expect(copy).toHaveAccessibleName(es ? /Copiar enlace/ : /Copy link/);
    await expect(page.locator('body')).not.toHaveAttribute('data-copied');
    await copy.press('Enter');
    await expect(page.locator('body')).toHaveAttribute('data-copied', 'https://utilibre.org' + path);
    await expect(page.getByText(es ? 'Enlace copiado.' : 'Link copied.', { exact: true })).toHaveAttribute('aria-live', 'polite');
    await page.evaluate(() => { document.body.dataset.deny = 'yes'; });
    await copy.press('Space');
    const fallback = page.locator('#publication-url');
    await expect(fallback).toHaveAccessibleName(/Page link|Enlace de/);
    await expect(fallback).toHaveValue('https://utilibre.org' + path);
    await expect(fallback).toBeFocused();
    await expect(page.getByText(es ? /Copiá manualmente/ : /Copy the selected link manually/)).toBeVisible();
    await expect(page.locator('a:is([href*="mastodon.social"],[href*="bsky.app"])[href*="' + sample + '"]')).toHaveCount(0);
  }
  await page.setViewportSize({width: 320, height: 740});
  for (const theme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(origin + '/es/acerca');
    await state(page, true, false);
    await page.keyboard.press('Tab');
    for (const href of [profile, bluesky]) {
      const link = page.locator('footer a[href="' + href + '"]');
      if (href === profile) await link.focus();
      else await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      expect(await link.evaluate(a => getComputedStyle(a).outlineStyle)).not.toBe('none');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await expect(page.getByRole('link', { name: /Publicaciones de Mastodon por RSS/ })).toHaveAttribute('href', profile + '.rss');
    await expect(page.getByRole('link', { name: /Publicaciones de Bluesky por RSS/ })).toBeVisible();
    await expect(page.locator('main a[href="' + bluesky + '"]')).toHaveText('@utilibre.org');
    await page.locator('.language-switch a[lang="en"]').click();
    await expect(page).toHaveURL(origin + '/en/about');
    await state(page, true, false);
    await expect(page.getByRole('link', { name: 'Bluesky @utilibre.org' })).toHaveAttribute('href', bluesky);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
  await page.waitForLoadState('networkidle');
  expect(outside).toEqual([]);
});

test('verification and guide links work with scripts disabled', async ({ browser }, info) => {
  const origin: string = info.config.metadata.ssrUrl;
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 800 } });
  try {
    const page = await context.newPage();
    const outside = await observe(page, origin);
    for (const path of ['/', '/en/about', '/es/acerca', '/en/transparency', '/es/transparencia', guide, task, collection]) {
      await page.goto(origin + path);
      await state(page, true, [guide, task, collection].includes(path));
      await expect(page.locator('[data-page-copy]:visible')).toHaveCount(0);
    }
    expect(outside).toEqual([]);
  } finally { await context.close(); }
});
