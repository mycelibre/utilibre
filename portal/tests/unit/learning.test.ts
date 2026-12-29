// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { DOMParser, parseHTML } from 'linkedom';
import { expect, it, vi } from 'vitest';
import type { PublicConfig } from '../../src/config';
import { translate } from '../../src/i18n';
import { renderPage } from '../../src/pages/pages';
import { parseRoute, translatedPath } from '../../src/routes';
import { renderPublicShell } from '../../src/server-render';
import { atomFeed } from '../../src/updates';

const origin = 'https://utilibre.org';
const config = { publicPortalOrigin: origin, projectName: 'Utilibre', enabledServices: [], listedServices: [] } as unknown as PublicConfig;

it.each(['en', 'es'] as const)('publishes ordered, unique and resolvable %s Atom entries', lang => {
  for (const publicPortalOrigin of ['', 'https://another.example', 'https://utilibre.org.example']) {
    expect(atomFeed({ ...config, publicPortalOrigin }, lang)).toBe('');
  }
  const xml = atomFeed(config, lang);
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  expect(doc.documentElement.getAttribute('xmlns')).toBe('http://www.w3.org/2005/Atom');
  expect(doc.documentElement.getAttribute('xml:lang')).toBe(lang);
  expect(doc.querySelector('link[rel=self]')?.getAttribute('href')).toBe(origin + '/' + lang + '/atom.xml');
  const items = [...doc.querySelectorAll('entry')];
  expect(items.length).toBeGreaterThanOrEqual(3);
  const ids = items.map(entry => entry.querySelector('id')!.textContent);
  expect(new Set(ids).size).toBe(items.length);
  const dates = items.map(entry => Date.parse(entry.querySelector('updated')!.textContent!));
  expect(dates.every(Number.isFinite)).toBe(true);
  expect(dates).toEqual([...dates].sort((a, b) => b - a));
  expect(Date.parse(doc.querySelector('updated')!.textContent!)).toBe(dates[0]);
  for (const entry of items) {
    const url = new URL(entry.querySelector('link')!.getAttribute('href')!);
    expect([url.origin, url.search]).toEqual([origin, '']);
    const route = parseRoute(url.pathname)!;
    expect(route.language).toBe(lang);
    expect(translatedPath(route, lang)).toBe(url.pathname);
    expect(route.page).not.toBe('not-found');
    if (url.hash) expect(parseHTML(renderPublicShell(route, config)).document.querySelector(url.hash)).toBeTruthy();
    expect(entry.querySelector('summary')?.textContent?.length).toBeGreaterThan(30);
  }
});

it.each(['/en/privacy-tests', '/es/pruebas-de-privacidad', '/en/workshops', '/es/talleres'])('renders the same exercises with and without scripts on %s', async path => {
  const route = parseRoute(path)!;
  const { document } = parseHTML(renderPublicShell(route, config));
  const articles = document.querySelectorAll('article.lesson');
  const teach = route.page === 'workshops';
  expect(articles).toHaveLength(teach ? 4 : 2);
  expect(document.querySelector('main button')).toBeNull();
  const print = vi.fn();
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', { print });
  try {
    const main = await renderPage(route, config, key => translate(route.language, key));
    expect(main.querySelectorAll('article.lesson')).toHaveLength(articles.length);
    for (const el of articles) expect(main.querySelector('#' + el.id)?.textContent).toBe(el.textContent);
    expect(main.querySelectorAll('a[download]')).toHaveLength(teach ? 5 : 2);
    expect(print).not.toHaveBeenCalled();
    main.querySelector('button')?.click();
    expect(print).toHaveBeenCalledTimes(teach ? 1 : 0);
  } finally { vi.unstubAllGlobals(); }
});

it.each(['en', 'es'] as const)('teaches both preview paths and every required handoff in %s', lang => {
  const es = lang === 'es';
  const workshop = parseRoute(es ? '/es/talleres' : '/en/workshops')!;
  const cfg = { ...config, enabledServices: ['qr-offline','miniqr'], listedServices: ['qr-offline','miniqr'],
    publicQrToolsUrl: 'https://camera.example/', publicQrUrl: 'https://image.example/' };
  const doc = parseHTML(renderPublicShell(workshop, cfg)).document;
  const activity = doc.querySelector('#qr')!;
  expect(activity.textContent).toContain('Mini QR');
  expect(activity.textContent).toContain('Upload QR Code Image');
  expect(activity.textContent).toContain(es ? 'Escanear Código QR' : 'Scan QR Code');
  expect(activity.textContent).toContain(es ? 'Iniciar Cámara' : 'Start Camera');
  expect(activity.textContent).toContain('https://example.org/taller');
  expect(activity.querySelector('a[href*="example.org"]')).toBeNull();
  expect(doc.querySelector('#photo')!.textContent).toContain('Scrub Exif Data');
  expect(doc.querySelector('#photo')!.textContent).toContain('Save Image');
  expect(doc.querySelector('#merge')!.textContent).toContain(es ? 'Fusionar PDF' : 'Merge PDFs');
  const route = parseRoute(activity.querySelector('a')!.getAttribute('href')!)!;
  expect(route.taskId).toBe('qr');
  const task = parseHTML(renderPublicShell(route, cfg)).document;
  expect(task.querySelector('main')!.textContent).toContain(es ? 'Biblioteca 7 - Sala B' : 'Library 7 - Room B');
  const preview = task.querySelector('main a[href="https://image.example/"]');
  expect(preview?.getAttribute('rel')).toBe('noopener noreferrer');
  expect(preview?.textContent).toContain('Mini QR');
  expect(task.querySelector('main a[href^="https://camera.example/"]')).toBeTruthy();
  const disabled = parseHTML(renderPublicShell(route, { ...cfg, enabledServices: ['qr-offline'], listedServices: ['qr-offline'] })).document;
  expect(disabled.querySelector('main a[href^="https://image.example/"]')).toBeNull();
});

it.each(['/es/talleres', '/en/workshops'])('keeps the redaction controls and the answer accessible in SSR at %s', path => {
  const route = parseRoute(path)!;
  const { document } = parseHTML(renderPublicShell(route, config));
  const lesson = document.querySelector('#redaction')!;
  const lang = route.language;
  expect(lesson.querySelector('.lesson-location')?.textContent).toBe(origin + path + '#redaction');
  expect([...lesson.querySelectorAll('a[download]')].map(a => a.getAttribute('href')))
    .toEqual(['a', 'b'].map(key => `/examples/pdf-receipt-${lang}-${key}.pdf`));
  expect(lesson.querySelector('summary')?.textContent).toContain(lang === 'es' ? 'Compará' : 'See');
  expect(lesson.querySelector('details')?.hasAttribute('open')).toBe(false);
  expect(lesson.querySelector('details p')?.textContent).toContain('PATIO-42');
  expect(lesson.querySelector('ol')?.textContent).toContain('Calle Falsa 123');
  expect(lesson.querySelector('ol')?.textContent).toContain('PATIO-43');
  expect(lesson.querySelector('a[rel="noreferrer"]')?.getAttribute('href'))
    .toBe(`https://help.libreoffice.org/latest/${lang === 'es' ? 'es' : 'en-US'}/text/shared/guide/redaction.html`);
  expect(lesson.querySelector('form, input, iframe, script, img')).toBeNull();
});
