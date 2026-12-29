// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { get } from 'node:http';
import { parseHTML } from 'linkedom';
import { expect, it } from 'vitest';

const official = 'https://utilibre.org';
const profile = 'https://mastodon.social/@utilibre';
const handle = '@utilibre@mastodon.social';
const bluesky = 'https://bsky.app/profile/utilibre.org';
const blueskyFeed = 'https://bsky.app/profile/did:plc:ow2fsfayibo46qkav44yplfl/rss';
const publication = 'at://did:plc:ow2fsfayibo46qkav44yplfl/site.standard.publication/3n5m47s2mbhla';
const discovery = '/.well-known/site.standard.publication';
const proof = 'link[rel~="me"]';
const creator = 'meta[name="fediverse:creator"],meta[property="fediverse:creator"]';

async function fixture(port: number, publicOrigin: string, preview: boolean, run: (base: string) => Promise<void>) {
  const base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['server/server.mjs'], {
    env: { PORT: String(port), LISTEN_ADDRESS: '127.0.0.1', PROJECT_NAME: 'Utilibre', DEFAULT_LANGUAGE: 'en',
      PUBLIC_PORTAL_ORIGIN: publicOrigin, PRIVATE_PREVIEW: preview ? '1' : '0',
      ENABLED_SERVICES: 'bentopdf,searxng', PUBLIC_PDF_URL: 'https://pdf.utility.test/', STATUS_SERVICES: '' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const closed = once(server, 'close');
  try {
    const [message] = await once(server.stderr, 'data', { signal: AbortSignal.timeout(6000) });
    expect(String(message)).toContain('portal listening on 127.0.0.1:' + port);
    await run(base);
  } finally {
    server.kill('SIGTERM');
    await closed;
  }
}

it('serves distinct ownership and editorial credit in the original bilingual HTML', async () => {
  await fixture(43946, official, false, async base => {
    const response = await fetch(base + discovery, { redirect: 'manual' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(response.headers.has('set-cookie')).toBe(false);
    expect(await response.text()).toBe(publication);
    const headOnly = await fetch(base + discovery, { method: 'HEAD' });
    expect(headOnly.status).toBe(200);
    expect(await headOnly.text()).toBe('');
    expect((await fetch(base + discovery, { method: 'POST' })).status).toBe(405);
    expect((await fetch(base + discovery + '?test=1')).status).toBe(404);
    const images = new Set<string>();
    const pages = [
      '/en/', '/es/', '/en/about', '/es/acerca', '/en/transparency', '/es/transparencia',
      '/en/guides', '/es/guias', '/en/security', '/es/seguridad', '/en/abuse', '/es/denunciar-abuso',
    ];
    const credited = [
      '/en/remove-photo-metadata', '/es/quitar-metadatos-foto', '/en/guides/private-photo', '/es/guias/foto-privada',
      '/en/collections/protect-before-sharing', '/es/colecciones/proteger-antes-de-compartir',
      '/en/pdf-tools', '/es/herramientas-pdf', '/en/qr-codes', '/es/codigos-qr',
    ];
    const excluded = [
      '/en/my-utilibre', '/es/mi-utilibre', '/en/select', '/es/seleccion', '/en/status', '/es/estado',
      '/en/tools/open-privately', '/en/?q=synthetic', '/es/?view=all', '/en/guides/private-photo?x=synthetic',
      '/?x=synthetic', '/en/not-a-real-route', '/en/support',
    ];
    for (const path of ['/', ...pages, ...credited, ...excluded]) {
      for (const language of path === '/' ? ['', 'en', 'es'] : ['']) {
        const response = await fetch(base + path, { redirect: 'manual', headers: {
          accept: 'text/html', ...(language ? { 'accept-language': language } : {}), 'x-forwarded-host': 'other.invalid',
        } });
        const missing = ['/en/not-a-real-route', '/en/support'].includes(path);
        expect(response.status, path).toBe(missing ? 404 : 200);
        expect(response.headers.get('content-type')).toMatch(/^text\/html/);
        expect(response.headers.get('referrer-policy')).toBe('no-referrer');
        expect(response.headers.get('content-security-policy')).toContain("connect-src 'self';");
        const html = await response.text();
        const { document } = parseHTML(html);
        const head = document.head;
        const eligible = !excluded.includes(path);
        const byline = credited.includes(path);
        expect(document.querySelectorAll(proof), path).toHaveLength(Number(eligible));
        expect(document.querySelectorAll(creator), path).toHaveLength(Number(byline));
        expect(head.querySelectorAll('meta[property="fediverse:creator"]')).toHaveLength(0);
        expect(head.querySelectorAll('meta[name="msvalidate.01"]')).toHaveLength(1);
        expect(head.querySelector('#public-page-config')).toBeTruthy();
        expect(document.querySelectorAll('footer a[href="' + profile + '"]'), path).toHaveLength(1);
        const es = document.documentElement.lang === 'es';
        const about = path === '/en/about' || path === '/es/acerca';
        const footer = document.querySelectorAll('footer a[href="' + bluesky + '"]');
        expect(footer, path).toHaveLength(1);
        expect(footer[0]?.textContent).toBe('Bluesky');
        expect(footer[0]?.getAttribute('aria-label')).toBe(es ? 'Utilibre en Bluesky' : 'Utilibre on Bluesky');
        expect([...document.querySelectorAll('a[href^="https://bsky.app/"]')].map(a => a.getAttribute('href')).sort())
          .toEqual(about ? [bluesky, bluesky, blueskyFeed].sort() : [bluesky]);
        for (const a of document.querySelectorAll('a[href^="https://bsky.app/"],a[href^="https://mastodon.social/"]')) {
          expect(a.getAttribute('rel')).toBe('noopener noreferrer');
          expect(a.getAttribute('target')).toBe('_blank');
          expect(a.getAttribute('referrerpolicy')).toBe('no-referrer');
        }
        expect(head.querySelector('link[href*="bsky.app"],meta[content*="bsky.app"],meta[name^="bsky:"],meta[property^="bluesky:"]')).toBeNull();
        expect(head.querySelector('#public-page-config')?.textContent).not.toContain('bsky.app');
        expect(document.querySelector('footer a[rel~="me"]')).toBeNull();
        expect(document.querySelector('button[data-page-copy]:not([hidden])')).toBeNull();
        if (eligible) {
          expect(head.querySelector(proof)?.getAttribute('href')).toBe(profile);
          const index = html.indexOf('<link rel="me" href="' + profile + '">');
          expect(index).toBeGreaterThan(0);
          expect(index).toBeLessThan(Math.min(8192, html.indexOf('id="public-structured-data"'), html.indexOf('id="public-page-config"')));
          expect(Buffer.byteLength(html), path).toBeLessThan(1_000_000);
          expect(head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(official + (path === '/' ? '/' + (language || 'en') + '/' : path));
          expect(head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
          const og = (property: string) => head.querySelector('meta[property="og:' + property + '"]')!.getAttribute('content');
          expect(og('url')).toBe(head.querySelector('link[rel="canonical"]')!.getAttribute('href'));
          expect(og('site_name')).toBe('Utilibre');
          expect(og('title')).toBe(document.title);
          expect(og('description')).toBe(head.querySelector('meta[name="description"]')!.getAttribute('content'));
          expect(og('description')?.trim()).toBeTruthy();
          expect(og('image:alt')).toContain(path.includes('/colecciones/') ? 'ejemplo ficticio'
            : path.includes('/collections/') ? 'fictional practice' : es ? 'Logo de Utilibre' : 'Utilibre logo');
          for (const lang of ['en', 'es', 'x-default']) {
            expect(head.querySelectorAll('link[rel="alternate"][hreflang="' + lang + '"]')).toHaveLength(1);
          }
          for (const selector of ['title','meta[name="description"]','meta[name="twitter:card"]',
            ...['url','title','description','site_name','image','image:alt'].map(p => 'meta[property="og:' + p + '"]')]) {
            expect(head.querySelectorAll(selector), selector).toHaveLength(1);
          }
          const image = new URL(head.querySelector('meta[property="og:image"]')!.getAttribute('content')!);
          expect(image.origin).toBe(official);
          expect(image.href).toBe(official + (path.includes('/colecciones/') || path.includes('/collections/')
            ? '/previews/collection-protect-' + (es ? 'es' : 'en') + '.png' : '/brand/png/icon-512.png'));
          images.add(image.pathname);
        }
        if (byline) expect(head.querySelector('meta[name="fediverse:creator"]')?.getAttribute('content')).toBe(handle);
        if (path === '/') {
          expect(response.headers.get('vary')).toMatch(/Accept-Language/i);
          expect(document.documentElement.lang).toBe(language || 'en');
        }
        const data = head.querySelector('#public-structured-data')?.textContent;
        if (eligible) expect(data).toBeTruthy();
        const graph = data ? JSON.parse(data)['@graph'] : [];
        const home = ['/', '/en/', '/es/'].includes(path);
        expect(graph.filter((item: Record<string, string>) => item['@type'] === 'Organization')).toHaveLength(Number(home));
        const docKey = path === '/en/guides/private-photo' ? '3n5m47s2mbila'
          : path === '/es/guias/foto-privada' ? '3n5m47s2mbjla' : '';
        const links = [...head.querySelectorAll('link[rel^="site.standard."]')];
        expect(links.map(a => [a.getAttribute('rel'), a.getAttribute('href')]), path).toEqual(
          home ? [['site.standard.publication', publication]]
            : docKey ? [['site.standard.document', 'at://did:plc:ow2fsfayibo46qkav44yplfl/site.standard.document/' + docKey]] : []);
        expect(graph.filter((item: Record<string, string>) => item.publisher)).toHaveLength(Number(home));
        if (home) {
          expect(graph[0]).toMatchObject({ '@type': 'WebSite', publisher: { '@id': official + '/#organization' } });
          expect(graph[1]['@type']).toBe('WebPage');
          expect(graph[2]).toEqual({ '@type': 'Organization', '@id': official + '/#organization', name: 'Utilibre', url: official + '/', sameAs: [profile, bluesky] });
        } else {
          expect(data || '').not.toContain(bluesky);
        }
        if (about) {
          expect(document.querySelector('main a[href="' + profile + '"]')?.textContent).toBe(handle);
          expect(document.querySelectorAll('main a[href="' + profile + '.rss"]')).toHaveLength(1);
          expect(document.querySelector('main a[href="' + bluesky + '"]')?.textContent).toBe('@utilibre.org');
          const privateLink = document.querySelector('main p a[href="' + (es ? '/es/seguridad' : '/en/security') + '"]');
          expect(privateLink?.parentElement?.textContent).toContain(es ? 'Seguinos en Mastodon o Bluesky' : 'Follow us on Mastodon or Bluesky');
        }
        if (path.endsWith('/select') || missing) expect(response.headers.get('x-robots-tag')).toContain('noindex');
      }
    }
    for (const path of images) {
      const response = await fetch(base + path, { redirect: 'manual' });
      expect(response.status, path).toBe(200);
      expect(response.headers.get('content-type')).toBe('image/png');
      expect(response.headers.has('set-cookie')).toBe(false);
      expect(Buffer.from(await response.arrayBuffer()).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    }
    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    expect(sitemap).toContain(official + '/en/guides/private-photo');
    expect(sitemap).not.toContain('mastodon.social');
    expect(sitemap).not.toContain('bsky.app');
    expect((await fetch(base + '/.well-known/atproto-did', { redirect: 'manual' })).status).toBe(404);
    for (const path of ['/_portal/config', '/healthz', '/credentials/', '/ots/en.html']) {
      const body = await (await fetch(base + path, { redirect: 'manual' })).text();
      expect(body).not.toContain('fediverse:creator');
      expect(body).not.toContain(profile);
      expect(body).not.toContain('bsky.app');
    }
  });
}, 20_000);

it.each([
  [43947, official, true], [43948, '', false], [43949, 'https://tools.utilibre.org', false], [43950, 'https://public.example', false],
] as const)('omits official identity for a preview or another publisher on port %i', async (port, origin, preview) => {
  await fixture(port, origin, preview, async base => {
    const unavailable = await fetch(base + discovery, { headers: { 'X-Forwarded-Host': 'utilibre.org' } });
    expect(unavailable.status).toBe(404);
    expect((await fetch(base + '/es/atom.xml', { headers: { 'X-Forwarded-Host': 'utilibre.org' } })).status).toBe(404);
    expect(await unavailable.text()).not.toContain(publication);
    for (const path of ['/en/about', '/es/guias/foto-privada', '/es/']) {
      const html = await new Promise<string>((resolve, reject) => {
        get(base, { path, headers: { Host: 'utilibre.org', 'X-Forwarded-Host': 'utilibre.org' } }, res => {
          let body = '';
          res.on('data', chunk => { body += chunk; });
          res.on('end', () => resolve(body));
        }).on('error', reject);
      });
      const { document } = parseHTML(html);
      expect(document.querySelectorAll(proof + ',' + creator + ',a[href^="https://mastodon.social/"]')).toHaveLength(0);
      expect(document.getElementById('public-structured-data')?.textContent || '').not.toContain(profile);
      expect(html).not.toContain('bsky.app');
      expect(html).not.toContain('/#organization');
      expect(document.head.querySelector('link[rel^="site.standard."]')).toBeNull();
    }
  });
}, 12_000);

it('serves Atom over GET and HEAD with real first-party destinations and stable identities', async () => {
  await fixture(43951, official, false, async base => {
    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    for (const [lang, tests, lessons] of [['en', 'privacy-tests', 'workshops'], ['es', 'pruebas-de-privacidad', 'talleres']]) {
      const prefix = '/' + lang + '/';
      const self = prefix + 'atom.xml';
      const res = await fetch(base + self, { headers: { 'X-Forwarded-Host': 'other.invalid' } });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/atom+xml; charset=utf-8');
      expect(res.headers.has('set-cookie')).toBe(false);
      const xml = await res.text();
      expect(xml).toContain('<id>' + official + self + '</id>');
      expect(xml).toContain(official + prefix + tests + '#cleaner');
      expect(xml).not.toContain('other.invalid');
      expect(await (await fetch(base + self + '?q=private-sentinel')).text()).toBe(xml);
      const head = await fetch(base + self, { method: 'HEAD' });
      expect(head.status).toBe(200);
      expect(head.headers.get('content-type')).toBe(res.headers.get('content-type'));
      expect(await head.text()).toBe('');
      expect((await fetch(base + self, { method: 'POST' })).status).toBe(405);
      expect(sitemap).not.toContain(self);
      for (const slug of [tests, lessons]) {
        const path = prefix + slug;
        expect(sitemap).toContain(official + path + '</loc>');
        const page = await fetch(base + path);
        expect(page.status).toBe(200);
        const { document } = parseHTML(await page.text());
        expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(official + path);
        expect(document.head.querySelectorAll('link[type="application/atom+xml"]')).toHaveLength(1);
        expect(document.head.querySelector('link[type="application/atom+xml"]')?.getAttribute('href')).toBe(official + self);
        expect(document.querySelector('footer a[href="'+self+'"]')).toBeTruthy();
        expect(Array.from(document.querySelectorAll('main article'), article => article.id))
          .toEqual(slug === tests ? ['cleaner', 'pdf'] : ['photo', 'merge', 'qr', 'redaction']);
        for (const sample of document.querySelectorAll('main a[download]')) {
          const file = await fetch(base + sample.getAttribute('href'));
          expect(file.status).toBe(200);
          expect(file.headers.get('content-type')).toBe(sample.getAttribute('href')?.endsWith('.jpg') ? 'image/jpeg' : 'application/pdf');
          expect((await file.arrayBuffer()).byteLength).toBeGreaterThan(300);
        }
      }
    }
  });
}, 15000);
