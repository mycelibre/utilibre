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
        expect(document.querySelector('footer a[rel~="me"]')).toBeNull();
        expect(document.querySelector('button[data-page-copy]:not([hidden])')).toBeNull();
        if (eligible) {
          expect(head.querySelector(proof)?.getAttribute('href')).toBe(profile);
          const index = html.indexOf('<link rel="me" href="' + profile + '">');
          expect(index).toBeGreaterThan(0);
          expect(index).toBeLessThan(Math.min(8192, html.indexOf('id="public-structured-data"'), html.indexOf('id="public-page-config"')));
          expect(Buffer.byteLength(html), path).toBeLessThan(1_000_000);
          expect(head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(official + (path === '/' ? '/' + (language || 'en') + '/' : path));
          for (const lang of ['en', 'es', 'x-default']) {
            expect(head.querySelectorAll('link[rel="alternate"][hreflang="' + lang + '"]')).toHaveLength(1);
          }
          for (const selector of ['title','meta[name="description"]','meta[name="twitter:card"]',
            ...['url','title','description','site_name','image','image:alt'].map(p => 'meta[property="og:' + p + '"]')]) {
            expect(head.querySelectorAll(selector), selector).toHaveLength(1);
          }
          const image = new URL(head.querySelector('meta[property="og:image"]')!.getAttribute('content')!);
          expect(image.origin).toBe(official);
          images.add(image.pathname);
        }
        if (byline) expect(head.querySelector('meta[name="fediverse:creator"]')?.getAttribute('content')).toBe(handle);
        if (path === '/') {
          expect(response.headers.get('vary')).toMatch(/Accept-Language/i);
          expect(document.documentElement.lang).toBe(language || 'en');
        }
        if (eligible) {
          const graph = JSON.parse(head.querySelector('#public-structured-data')!.textContent!)['@graph'];
          const home = ['/', '/en/', '/es/'].includes(path);
          expect(graph.filter((item: Record<string, string>) => item['@type'] === 'Organization')).toHaveLength(Number(home));
          if (home) {
            expect(graph[0]).toMatchObject({ '@type': 'WebSite', publisher: { '@id': official + '/#organization' } });
            expect(graph[1]['@type']).toBe('WebPage');
            expect(graph[2]).toEqual({ '@type': 'Organization', '@id': official + '/#organization', name: 'Utilibre', url: official + '/', sameAs: [profile] });
          }
        }
        if (path.endsWith('/about') || path.endsWith('/acerca')) {
          expect(document.querySelector('main a[href="' + profile + '"]')?.textContent).toBe(handle);
          expect(document.querySelectorAll('main a[href="' + profile + '.rss"]')).toHaveLength(1);
        }
        if (path.endsWith('/select') || missing) expect(response.headers.get('x-robots-tag')).toContain('noindex');
      }
    }
    for (const path of images) {
      const response = await fetch(base + path, { redirect: 'manual' });
      expect(response.status, path).toBe(200);
      expect(response.headers.get('content-type')).toBe('image/png');
      expect(Buffer.from(await response.arrayBuffer()).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    }
    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    expect(sitemap).toContain(official + '/en/guides/private-photo');
    expect(sitemap).not.toContain('mastodon.social');
    for (const path of ['/_portal/config', '/healthz', '/credentials/', '/ots/en.html']) {
      const body = await (await fetch(base + path, { redirect: 'manual' })).text();
      expect(body).not.toContain('fediverse:creator');
      expect(body).not.toContain(profile);
    }
  });
}, 20_000);

it.each([
  [43947, official, true], [43948, '', false], [43949, 'https://tools.utilibre.org', false], [43950, 'https://public.example', false],
] as const)('omits official identity for a preview or another publisher on port %i', async (port, origin, preview) => {
  await fixture(port, origin, preview, async base => {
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
    }
  });
}, 12_000);
