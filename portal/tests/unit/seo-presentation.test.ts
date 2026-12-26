import { tasks, taskPath } from '../../src/pages/task-index.ts';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { describe, expect, it, vi } from 'vitest';
import type { PublicConfig } from '../../src/config';
import { pageSeo, serializeStructuredData } from '../../src/seo';
import { renderPublicShell } from '../../src/server-render';
import { practicalGuides, practicalGuidePath } from '../../src/pages/practical-guide-data';
import { scenarioCollections, collectionPath } from '../../src/pages/scenario-collection-data';
import { parseRoute, routePath, type Route } from '../../src/routes';

const origin = 'https://public.example';
const config = {
  publicPortalOrigin: origin, projectName: 'Utilibre', defaultLanguage: 'en',
  projectTagline: '', projectTaglineEn: '', projectTaglineEs: '',
  supportUrl: '', contactUrl: '', sourceCodeUrl: '', enabledServices: [], listedServices: [],
} as unknown as PublicConfig;

describe('search presentation follows real bilingual content', () => {
  it('reserves both profiles for Utilibre and credits only public pages on Mastodon', () => {
    const home = parseRoute('/en/')!;
    const own = { ...config, publicPortalOrigin: 'https://utilibre.org' };
    for (const publicPortalOrigin of ['', origin, 'https://utilibre.org.example']) {
      const other = { ...config, publicPortalOrigin };
      const shell = renderPublicShell(home, other);
      expect(shell).not.toContain('mastodon.social');
      expect(shell).not.toContain('bsky.app');
      const seo = pageSeo(home, other, '', own.publicPortalOrigin);
      expect(seo.fediverseCreator).toBe('');
      expect(seo.verificationUrl).toBe('');
      expect(serializeStructuredData(seo.structuredData)).not.toContain('/#organization');
    }
    expect(pageSeo(home, own)).toMatchObject({ verificationUrl: 'https://mastodon.social/@utilibre', fediverseCreator: '' });
    expect(pageSeo(home, own, '?q=synthetic').fediverseCreator).toBe('');
    for (const page of ['my', 'select', 'not-found'] as const) {
      expect(pageSeo({ language: 'es', page }, own).fediverseCreator).toBe('');
    }
  });

  it('renders current service disclosures without assuming every provider is available', () => {
    const current = {
      ...config, publicStatusUrl: 'https://status.example/', publicSearchUrl: 'https://search.example/',
      publicPasteUrl: 'https://paste.example/', publicPdfUrl: 'https://pdf.example/',
      privatebinDeployedVersion: '2.1.1-local', searxngDeployedVersion: '2026.12-test',
      supportUrl: 'https://support.example/', enabledServices: ['searxng', 'privatebin', 'bentopdf'],
    };
    for (const language of ['en', 'es'] as const) {
      const render = (page: Parameters<typeof routePath>[0], query = '') => {
        const route = parseRoute(routePath(page, language))!;
        return parseHTML(renderPublicShell(route, current, query)).document;
      };
      const disclosure = render('transparency');
      expect(disclosure.querySelector('main a[href="https://status.example/"]')).toBeTruthy();
      expect(disclosure.querySelector('#privacy-privatebin')?.textContent).toContain(current.privatebinDeployedVersion);
      expect(disclosure.querySelector('#privacy-searxng')?.textContent).toContain(current.searxngDeployedVersion);
      const catalog = render('home', '?view=public');
      const cards = catalog.querySelectorAll('main [data-catalog-id]');
      expect(cards.length).toBeGreaterThan(3);
      for (const card of cards) {
        const id = card.getAttribute('data-catalog-id');
        expect(disclosure.querySelector('#privacy-' + id), id ?? '').toBeTruthy();
      }
      const search = render('home', '?q=OpenTimestamps&view=all');
      expect(search.querySelectorAll('[data-catalog-id]')).toHaveLength(1);
      expect(search.querySelector('a[href="/ots/' + language + '.html"]')).toBeTruthy();
      for (const page of ['software', 'privacy', 'security', 'abuse', 'your-data', 'offline', 'about', 'support', 'my', 'acceptable', 'labels', 'pdf', 'qr'] as const) {
        const doc = render(page);
        expect(doc.querySelectorAll('main h1'), page).toHaveLength(1);
        expect(doc.querySelector('main')?.textContent, page).not.toContain('undefined');
        expect(doc.querySelector('main a[href^="javascript:"]'), page).toBeNull();
      }
    }
  });

  it('uses the visible guide/collection hierarchy and canonical URLs in breadcrumbs', () => {
    for (const language of ['en', 'es'] as const) {
      const paths = [
        ...practicalGuides.map(guide => practicalGuidePath(guide.id, language)),
        ...tasks.map(task => taskPath(task, language)),
        ...scenarioCollections.map(collection => collectionPath(collection.id, language)),
      ];
      for (const path of paths) {
        const route = parseRoute(path)!;
        const official = { ...config, publicPortalOrigin: 'https://utilibre.org' };
        expect(pageSeo(route, official), path).toMatchObject({
          verificationUrl: 'https://mastodon.social/@utilibre', fediverseCreator: '@utilibre@mastodon.social',
        });
        expect(pageSeo(route, official, '?fictional'), path).toMatchObject({ verificationUrl: '', fediverseCreator: '' });
        const seo = pageSeo(route, config, '?utm_source=fictional');
        const graph = JSON.parse(serializeStructuredData(seo.structuredData))['@graph'];
        const breadcrumb = graph.find((node: { '@type': string }) => node['@type'] === 'BreadcrumbList');
        const page = graph.find((node: { '@type': string }) => node['@type'] === 'WebPage');
        const { document } = parseHTML(renderPublicShell(route, config));
        const links = new Set([...document.querySelectorAll('a[href]')].map(link => new URL(link.getAttribute('href')!, origin + path).href));
        expect(breadcrumb['@id'], path).toBe(origin + path + '#breadcrumb');
        expect(page.breadcrumb, path).toEqual({ '@id': breadcrumb['@id'] });
        const items = breadcrumb.itemListElement;
        expect(items, path).toHaveLength(route.page === 'guide' ? 3 : 2);
        expect(items[0].item, path).toBe(origin + routePath('home', language));
        if (route.page === 'guide') expect(items[1].item, path).toBe(origin + routePath('guides', language));
        for (const [index, item] of items.entries()) {
          expect(item.position, path).toBe(index + 1);
          expect(item['@type'], path).toBe('ListItem');
          expect(item.name.trim().length, path).toBeGreaterThan(0);
          expect(new URL(item.item).origin, path).toBe(origin);
          expect(new URL(item.item).search, path).toBe('');
          if (index < items.length - 1) expect(links.has(item.item), `${path}: visible ancestor ${item.item}`).toBe(true);
        }
        expect(items.at(-1).item, path).toBe(origin + path);
        expect(items.at(-1).name, path).toBe(document.querySelector('h1')!.textContent);
      }
    }
  });

  it('keeps edited search titles and descriptions aligned in build, browser and server metadata', () => {
    const metadata = JSON.parse(readFileSync(new URL('../../dist/page-metadata.json', import.meta.url), 'utf8'));
    for (const guide of practicalGuides) for (const language of ['en', 'es'] as const) {
      const path = practicalGuidePath(guide.id, language);
      const copy = guide.copy[language];
      const seo = pageSeo(parseRoute(path)!, config);
      expect(metadata[path].title, path).toBe(copy.seoTitle || copy.title);
      expect(metadata[path].description, path).toBe(copy.seoDescription || copy.intro);
      expect(seo.title, path).toBe(`${metadata[path].title} | Utilibre`);
      expect(seo.description, path).toBe(metadata[path].description);
    }
  });

  it('never advertises breadcrumb search markup for private previews, filters or missing pages', () => {
    const route: Route = { language: 'es', page: 'guide', guideId: 'scan' };
    expect(pageSeo(route, { ...config, publicPortalOrigin: '' }).structuredData).toBeNull();
    expect(pageSeo({ language: 'en', page: 'home' }, config, '?q=private').structuredData).toBeNull();
    expect(pageSeo({ language: 'en', page: 'not-found' }, config).structuredData).toBeNull();
    expect(pageSeo({ language: 'en', page: 'status' }, config).structuredData).toBeNull();
  });
});

it('renders script-free status and integration fallbacks without replacing the calling document', () => {
  const previous = parseHTML('<html><body>existing document</body></html>').document;
  vi.stubGlobal('document', previous);
  try {
    for (const language of ['en', 'es'] as const) {
      for (const route of [
        { language, page: 'tool', toolId: 'private-router' },
        { language, page: 'tool', toolId: 'retired' },
        { language, page: 'status' },
      ] as const) {
        const doc = parseHTML(renderPublicShell(route, config)).document;
        expect(doc.querySelectorAll('main h1')).toHaveLength(1);
        expect(doc.querySelector('main p')?.textContent).toContain('JavaScript');
        expect(doc.querySelector('main form')).toBeNull();
        expect(globalThis.document).toBe(previous);
        expect(previous.body.textContent).toBe('existing document');
      }
    }
  } finally { vi.unstubAllGlobals(); }
});
