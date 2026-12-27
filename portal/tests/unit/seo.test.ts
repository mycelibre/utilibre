import { tasks, taskPath } from '../../src/pages/task-index.ts';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { get } from 'node:http';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { practicalGuides, practicalGuidePath } from '../../src/pages/practical-guide-data';
import { scenarioCollections, collectionPath } from '../../src/pages/scenario-collection-data';

const base = 'http://127.0.0.1:43897';
const origin = 'https://public.example';
let server: ChildProcess;

describe('public SEO without tracking or private-content indexing', () => {
  beforeAll(async () => {
    server = spawn(process.execPath, ['server/server.mjs'], {
      cwd: process.cwd(),
      env: {
        ...process.env, PORT: '43897', LISTEN_ADDRESS: '127.0.0.1', PRIVATE_PREVIEW: '0',
        PUBLIC_PORTAL_ORIGIN: origin, PROJECT_NAME: 'Utilibre', DEFAULT_LANGUAGE: 'en',
        ENABLED_SERVICES: 'searxng,redlib,bentopdf,reactive-resume,openresume,omnitools,zip-manager,rawgraphs,audiomass,minipaint,jscad,kittygram', LISTED_SERVICES: '',
        PUBLIC_JSCAD_URL: 'https://jscad.public.example/', PUBLIC_INSTAGRAM_URL: 'https://gram.public.example/',
        PUBLIC_REDDIT_URL: 'https://redlib.public.example/',
        PUBLIC_SEARCH_URL: 'https://search.public.example/', PUBLIC_PDF_URL: 'https://pdf.public.example/',
        PUBLIC_RESUME_URL: 'https://cv.public.example/', PUBLIC_LOCAL_RESUME_URL: 'https://localcv.public.example/', PUBLIC_TRANSCRIBE_URL: '',
        PUBLIC_TOOLS_URL: 'https://tools.public.example/', PUBLIC_ZIP_URL: 'https://zip.public.example/',
        PUBLIC_CHARTS_URL: 'https://charts.public.example/', PUBLIC_AUDIO_URL: 'https://audio.public.example/',
        PUBLIC_PAINT_URL: 'https://paint.public.example/',
        SUPPORT_URL: 'https://liberapay.com/example/', STATUS_SERVICES: '',
      },
      stdio: 'ignore',
    });
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(`${base}/healthz`)).ok) return; } catch { /* Wait for startup. */ }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('SEO fixture server failed to start');
  });
  afterAll(() => server?.kill('SIGTERM'));

  it('only redirects the exact www alias and keeps encoded paths and query parameters on the configured origin', async () => {
    const read = (host: string, path: string, method = 'GET') => new Promise<[number, string | undefined]>((resolve, reject) => {
      get(base, { path, method, headers: { Host: host, 'X-Forwarded-Host': 'www.public.example' } }, res => {
        res.resume();
        resolve([res.statusCode!, res.headers.location]);
      }).on('error', reject);
    });
    for (const [host, path] of [['www.public.example', '/es/guias/abrir-con-utilibre'], ['WWW.PUBLIC.EXAMPLE:443', '/en/guides/markdown-html-pdf'], ['www.public.example.:80', '/a%2Fb?x=%26&x=2'], ['www.public.example', '//other.invalid/']] as const) {
      expect(await read(host, path)).toEqual([308, origin + path]);
    }
    expect(await read('www.public.example', '/', 'HEAD')).toEqual([308, origin + '/']);
    expect(await read('www.public.example', '/es/', 'POST')).toEqual([405, undefined]);
    for (const host of ['public.example', 'www.public.example.invalid', 'www.public.example:9000']) {
      expect(await read(host, '/es/')).toEqual([200, undefined]);
    }
  });

  it('serves both Select previews without indexing, advertising or linking to them', async () => {
    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    for (const [path, title] of [['/en/select', 'Utilibre Select'], ['/es/seleccion', 'La selección de Utilibre']] as const) {
      expect(sitemap).not.toContain(origin + path);
      const home = await (await fetch(base + path.slice(0, 4))).text();
      expect(home).not.toContain('href="' + path + '"');
      for (const suffix of ['', '/?preview=true']) {
        const response = await fetch(base + path + suffix);
        expect(response.status).toBe(200);
        expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
        const { document } = parseHTML(await response.text());
        expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex,nofollow');
        expect(document.querySelector('h1')?.textContent).toBe(title);
        expect(document.querySelector('#public-structured-data, .select-category')).toBeNull();
      }
    }
  });

  it('links the Redlib catalog entry to the localized guide with a stable canonical in both languages', async () => {
    for (const language of ['en', 'es'] as const) {
      const path = language === 'es' ? '/es/guias/abrir-con-utilibre' : '/en/guides/open-with-utilibre';
      const catalog = parseHTML(await (await fetch(base + '/' + language + '/?view=all')).text()).document;
      const launch = catalog.querySelector('a[href="https://redlib.public.example/"]');
      expect(launch?.closest('li')?.querySelector(`a[href="${path}"]`)).toBeTruthy();
      const guide = parseHTML(await (await fetch(base + path)).text()).document;
      expect(guide.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(origin + path);
    }
  });

  it('provides local, discoverable sample projects and working privacy links without JavaScript', async () => {
    for (const language of ['en', 'es'] as const) {
      const read = async (path: string) => parseHTML(await (await fetch(base + path)).text()).document;
      const home = await read('/' + language + '/');
      const links = [...home.querySelectorAll('nav[aria-labelledby="practice-title"] a')];
      expect(home.querySelector('#catalog .catalog-ledger-header #catalog-title')).not.toBeNull();
      expect(home.querySelector('#practice-title + nav[aria-labelledby="practice-title"]')).not.toBeNull();
      expect(home.querySelector('#practice-title')?.textContent).toBe(
        language === 'es' ? 'Practicá con archivos de ejemplo' : 'Try a project with sample files',
      );
      // OpenResume and JSCAD are configured. The Markdown workflow also needs IT-Tools.
      expect(links.map(a => a.getAttribute('href'))).toEqual([practicalGuidePath('openresume', language), practicalGuidePath('jscad', language)]);
      const all = await read('/' + language + '/?view=all');
      const target = await read(language === 'es' ? '/es/transparencia' : '/en/transparency');
      const tasks = all.querySelectorAll('[data-catalog-id^="omni-"]');
      expect(tasks.length).toBeGreaterThan(1);
      for (const task of tasks) {
        const href = task.querySelector('a[href*="#privacy-"]')!.getAttribute('href')!;
        expect(href.split('#')[1]).toBe('privacy-omnitools');
        expect(target.getElementById('privacy-omnitools')).not.toBeNull();
      }
      const gram = all.querySelector('[data-catalog-id="kittygram"]')!;
      expect(gram.querySelector('.catalog-ledger-access')).not.toBeNull();
      expect(gram.querySelector('.catalog-ledger-launch')?.getAttribute('href')).toBe('https://gram.public.example/');
    }
  });

  it('connects practical tasks using distinct public guides in the same language', async () => {
    for (const language of ['en', 'es'] as const) {
      for (const [from, to] of [['open-with', 'link-cleaner'], ['jscad', 'grid'], ['markdown-export', 'mindmap'],
        ['librespeed', 'transfer'], ['shared-board', 'starting-projects'], ['glyphr', 'transfer']] as const) {
        const path = practicalGuidePath(from, language);
        const page = parseHTML(await (await fetch(base + path)).text()).document;
        const next = practicalGuidePath(to, language);
        expect(page.querySelectorAll(`main nav a[href="${next}"]`), path).toHaveLength(1);
        expect(page.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(origin + path);
        expect(page.querySelector('meta[name=robots]')?.getAttribute('content')).toBe('index,follow');
      }
    }
  });

  it('serves the Librehosters record as JSON with working local policy and logo links', async () => {
    const response = await fetch(base + '/librehost.json');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^application\/json\b/);
    expect(response.headers.get('set-cookie')).toBeNull();
    const record = await response.json();
    expect(record).toMatchObject({
      '@type': 'Organization', name: 'Utilibre', homeUrl: 'https://utilibre.org/',
      communicationLanguages: ['es', 'en'], contactUrl: 'mailto:admin@utilibre.org', isServiceProvider: true,
    });
    expect(Date.parse(record.dateModified)).toBeGreaterThanOrEqual(Date.parse(record.dateCreated));
    for (const address of [record.logo, record.privacyPolicyUrl, record.termsOfServiceUrl]) {
      const url = new URL(address);
      expect(url.origin).toBe('https://utilibre.org');
      const target = await fetch(base + url.pathname, { redirect: 'manual' });
      expect(target.status).toBe(200);
      expect(target.headers.get('content-type')).toContain(address === record.logo ? 'image/svg+xml' : 'text/html');
    }
  });

  it('serves the owner-approved Bing proof in homepage heads without JavaScript', async () => {
    for (const path of ['/', '/en/', '/es/']) {
      const response = await fetch(base + path);
      const { document } = parseHTML(await response.text());
      expect(response.status).toBe(200);
      expect(document.querySelectorAll('meta[name="msvalidate.01"]')).toHaveLength(1);
      expect(document.head.querySelector('meta[name="msvalidate.01"]')?.getAttribute('content'))
        .toBe('869B9D9B9808B7A9C5DB07667526B433');
      expect(response.headers.get('set-cookie')).toBeNull();
    }
  });

  it('links both verification clients from the default catalog and uses the portal icons', async () => {
    for (const language of ['en', 'es']) {
      const home = parseHTML(await (await fetch(`${base}/${language}/`)).text()).document;
      const path = `/ots/${language}.html`;
      const shortcuts = [...home.querySelectorAll('.ledger-finder #verify-files a')];
      expect(shortcuts.map(link => link.getAttribute('href'))).toEqual([path, `/credentials/?lang=${language}`]);
      expect(shortcuts[0]?.textContent).toContain('OpenTimestamps');
      expect(shortcuts[1]?.textContent).toContain('C2PA');
      expect(home.querySelector('[data-catalog-id="opentimestamps"] .catalog-ledger-launch')?.getAttribute('href')).toBe(path);
      expect(home.querySelector('[data-catalog-id="c2pa"] .catalog-ledger-launch')?.getAttribute('href')).toBe(`/credentials/?lang=${language}`);
      const ots = parseHTML(await (await fetch(base + path)).text()).document;
      const icons = (doc: typeof home) => Array.from(doc.head.querySelectorAll('link[rel*="icon"]'), el => el.getAttribute('href'));
      expect(icons(ots)).toEqual(icons(home));
      expect(ots.querySelector('header .brand img')?.getAttribute('src')).toBe('/brand/favicon/utilibre-appicon-simple.svg');
    }
  });

  it('distinguishes direct search, offsite monitoring and the two browser clients', async () => {
    for (const path of ['/en/transparency', '/es/transparencia']) {
      const { document } = parseHTML(await (await fetch(base + path)).text());
      expect(document.querySelector('.architecture-diagram')?.textContent).toContain('Uptime Kuma');
      expect(document.querySelector('#privacy-searxng')?.textContent).toContain('search.utilibre.org');
      expect(document.querySelector('#privacy-searxng')?.textContent).not.toContain('Cloudflare');
      expect(document.querySelector('#privacy-uptime-kuma')?.textContent).toContain('status.utilibre.org');
      for (const client of ['opentimestamps', 'c2pa']) {
        expect(document.querySelector('#privacy-' + client)?.textContent).toMatch(/16 (December|de diciembre de) 2026/);
      }
    }
  });

  it('renders real bilingual content, privacy details and launch links before JavaScript', async () => {
    for (const language of ['en', 'es']) {
      const response = await fetch(`${base}/${language}/?view=all`);
      const html = await response.text();
      const { document } = parseHTML(html);
      expect(response.status).toBe(200);
      expect(document.querySelectorAll('h1')).toHaveLength(1);
      expect(document.querySelectorAll('#main-content')).toHaveLength(1);
      expect(document.querySelectorAll('[data-catalog-id]').length).toBe(20);
      expect(document.querySelector('[data-catalog-id="opentimestamps"] .catalog-ledger-launch')?.getAttribute('href')).toBe(`/ots/${language}.html`);
      expect(document.querySelector('[data-catalog-id="c2pa"] .catalog-ledger-launch')?.getAttribute('href')).toBe(`/credentials/?lang=${language}`);
      expect(document.querySelector('[data-catalog-id="zip-manager"] .catalog-ledger-launch')?.getAttribute('href')).toBe(`https://zip.public.example/?lang=${language}`);
      expect(document.querySelector('[data-catalog-id="rawgraphs"] .catalog-ledger-launch')?.getAttribute('href')).toBe('https://charts.public.example/');
      expect(document.querySelector('[data-catalog-id="omni-csv-json"] .catalog-ledger-launch')?.getAttribute('href')).toBe(`https://tools.public.example/csv/csv-to-json?lng=${language}`);
      expect(document.querySelector('[data-catalog-id="bentopdf"] .catalog-ledger-launch')?.getAttribute('href')).toBe(`https://pdf.public.example/${language === 'es' ? 'es/' : ''}`);
      expect(document.querySelector('[data-catalog-id="reactive-resume"]')).toBeNull();
      expect(html).not.toContain('https://cv.public.example/');
      expect(document.querySelector('[data-catalog-id="openresume"] .catalog-ledger-launch')?.getAttribute('href')).toMatch(/^https:\/\/localcv\.public\.example\//);
      expect(html).not.toContain('data-catalog-id="whisper-web"');
      expect(document.querySelector('label[for="catalog-query"]')).not.toBeNull();
      expect(document.querySelector('form[method="get"]')?.getAttribute('action')).toBe(`/${language}/#catalog`);
      expect(document.querySelector('nav[aria-label]')).not.toBeNull();
      const settings = JSON.parse(document.getElementById('public-page-config')!.textContent!);
      expect(settings).toEqual(await (await fetch(`${base}/_portal/config`)).json());
      expect(settings).not.toHaveProperty('STATUS_SERVICES');
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${origin}/${language}/`);
      expect(document.querySelector('link[hreflang="x-default"]')?.getAttribute('href')).toBe(`${origin}/en/`);
      expect(response.headers.get('content-encoding')).toBe('gzip');
      expect(response.headers.get('x-robots-tag')).toBe('noindex, follow');
      expect(response.headers.get('set-cookie')).toBeNull();
      const scripts = [...document.querySelectorAll('script[src]')];
      expect(scripts.every((s) => s.getAttribute('src')?.startsWith('/assets/'))).toBe(true);
    }
  });

  it('lists only canonical public pages in a sitemap with reciprocal language alternatives', async () => {
    const response = await fetch(`${base}/sitemap.xml`);
    expect(response.status).toBe(200);
    const sitemap = await response.text();
    const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]!);
    const learning = ['/en/privacy-tests', '/es/pruebas-de-privacidad', '/en/workshops', '/es/talleres'];
    for (const path of learning) expect(urls).toContain(origin + path);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toHaveLength(32 + learning.length + (practicalGuides.length + scenarioCollections.length + tasks.length) * 2);
    for (const guide of practicalGuides) for (const language of ['en', 'es'] as const) {
      expect(urls, guide.id).toContain(origin + practicalGuidePath(guide.id, language));
    }
    for (const task of tasks) for (const language of ['en', 'es'] as const) {
      const path = taskPath(task, language);
      expect(urls).toContain(origin + path);
      const response = await fetch(base + path);
      expect(response.status).toBe(200);
      const { document } = parseHTML(await response.text());
      expect(document.querySelector('h1')?.textContent).toBe(task.title[language]);
      expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(origin + path);
      for (const l of ['en','es'] as const) {
        expect(document.querySelector('link[hreflang="'+l+'"]')?.getAttribute('href')).toBe(origin + taskPath(task,l));
      }
    }
    for (const collection of scenarioCollections) for (const language of ['en', 'es'] as const) {
      expect(urls).toContain(origin + collectionPath(collection.id, language));
      const page = await fetch(base + collectionPath(collection.id, language));
      const { document } = parseHTML(await page.text());
      expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(`${origin}/previews/collection-${collection.id}-${language}.png`);
      const image = await fetch(`${base}/previews/collection-${collection.id}-${language}.png`);
      expect(image.status).toBe(200);
      expect(image.headers.get('content-type')).toContain('image/png');
    }
    for (const path of ['/en/security', '/en/your-data', '/es/seguridad', '/es/tus-datos']) expect(urls).toContain(origin + path);
    for (const path of ['/es/security', '/es/your-data']) expect(urls).not.toContain(origin + path);
    expect(urls).toContain('https://public.example/en/guides/shared-whiteboard');
    expect(urls).toContain('https://public.example/es/guias/pizarra-compartida');
    expect(urls).toContain('https://public.example/en/my-utilibre');
    expect(urls).toContain('https://public.example/es/herramientas-sin-conexion');
    expect(new Set(urls).size).toBe(urls.length);
    expect(sitemap).not.toContain('lastmod');
    const titles = new Set();
    const descriptions = new Set();
    for (const url of urls) {
      expect(url.startsWith(`${origin}/`)).toBe(true);
      expect(url).not.toMatch(/\?|#|\/(tools|herramientas|services|servicios|status|estado|api|_portal)(\/|$)/);
      const page = await fetch(base + new URL(url).pathname, { redirect: 'manual' });
      expect(page.status, url).toBe(200);
      const { document } = parseHTML(await page.text());
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index,follow');
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url);
      expect(document.querySelectorAll('h1'), url).toHaveLength(1);
      expect(document.querySelector('h1')?.textContent?.trim().length).toBeGreaterThan(0);
      const metaDescriptions = [...document.querySelectorAll('meta')]
        .filter(meta => meta.getAttribute('name')?.toLowerCase() === 'description');
      expect(metaDescriptions, url).toHaveLength(1);
      expect(document.head.contains(metaDescriptions[0]!), url).toBe(true);
      for (const image of document.querySelectorAll('img')) expect(image.hasAttribute('alt'), url).toBe(true);
      for (const language of ['en', 'es']) expect(document.querySelector(`link[hreflang="${language}"]`)?.getAttribute('href')).toMatch(new RegExp(`^https://public\\.example/${language}/`));
      const description = document.querySelector('meta[name="description"]')?.getAttribute('content');
      expect(description?.length, url).toBeGreaterThan(30);
      descriptions.add(description);
      const schema = JSON.parse(document.getElementById('public-structured-data')!.textContent!);
      expect(schema['@graph'].find((item: Record<string, string>) => item['@type'] === 'WebPage')).toMatchObject({
        '@id': url, url, name: document.title, description, inLanguage: new URL(url).pathname.split('/')[1],
      });
      titles.add(document.title);
    }
    expect(titles.size).toBe(urls.length);
    expect(descriptions.size).toBe(urls.length);
    const robots = await (await fetch(`${base}/robots.txt`)).text();
    expect(robots).toContain(`Sitemap: ${origin}/sitemap.xml`);
    expect(robots).toContain('Disallow: /_portal/');
    expect(robots).not.toContain('Disallow: /assets');
    expect(robots).not.toContain('Disallow: /en/tools');
  });

  it('links every maintained guide from the initial bilingual guide index', async () => {
    for (const language of ['en', 'es'] as const) {
      const path = language === 'es' ? '/es/guias' : '/en/guides';
      const { document } = parseHTML(await (await fetch(base + path)).text());
      const links = [...document.querySelectorAll('.guide-index a[href]')].map((link) => link.getAttribute('href'));
      expect(links).toHaveLength(practicalGuides.length);
      expect(new Set(links).size).toBe(links.length);
      for (const guide of practicalGuides) expect(links, guide.id).toContain(practicalGuidePath(guide.id, language));
    }
  });

  it('isolates the browser clients and their network permissions', async () => {
    const policy = async (path: string) => {
      const response = await fetch(base + path, { method: 'HEAD' });
      expect(response.status).toBe(200);
      expect(response.headers.get('referrer-policy')).toBe('no-referrer');
      return response.headers.get('content-security-policy')!;
    };
    for (const lang of ['en', 'es']) {
      const ots = await policy('/ots/' + lang + '.html');
      expect(ots).toContain('connect-src https://alice.btc.calendar.opentimestamps.org https://bob.btc.calendar.opentimestamps.org;');
      expect(ots).not.toContain('unsafe-');
      const credentials = await policy('/credentials/?lang=' + lang);
      expect(credentials).toContain("connect-src 'self' blob:");
      expect(credentials).toContain("worker-src 'self'");
      expect(credentials).not.toContain('https:');
    }
    expect(await policy('/credentials/c2pa-worker.js')).toContain("connect-src 'none'");
  });

  it('provides truthful structured data without relaxing CSP or inventing ratings', async () => {
    const response = await fetch(`${base}/en/`, { headers: { Host: 'evil.example', 'X-Forwarded-Host': 'evil.example' } });
    const html = await response.text();
    const { document } = parseHTML(html);
    const text = document.getElementById('public-structured-data')!.textContent!;
    const data = JSON.parse(text);
    expect(data['@graph'][0]).toMatchObject({ '@type': 'WebSite', name: 'Utilibre', url: `${origin}/` });
    expect(text).not.toMatch(/aggregateRating|review|SearchAction/);
    expect(html).not.toContain('evil.example');
    const csp = response.headers.get('content-security-policy')!;
    expect(csp).toContain(`'sha256-${createHash('sha256').update(text).digest('base64')}'`);
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|https:/);
    expect(csp).toContain("connect-src 'self'");
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  });

  it('renders useful task guides and practice files without enabling disabled tools', async () => {
    for (const [language, path] of [['en', 'pdf-tools'], ['es', 'herramientas-pdf']]) {
      const response = await fetch(`${base}/${language}/${path}?utm_source=example`);
      const { document } = parseHTML(await response.text());
      expect(response.status).toBe(200);
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${origin}/${language}/${path}`);
      expect(document.querySelector('#ocr')).not.toBeNull();
      expect(document.querySelector('#merge')).not.toBeNull();
      expect(document.querySelector('.guide-actions a')?.getAttribute('href')).toBe(`https://pdf.public.example/${language === 'es' ? 'es/' : ''}merge-pdf.html`);
      expect(document.querySelectorAll('[download]')).toHaveLength(2);
      const guideText = document.querySelector('#main-content')?.textContent;
      expect(guideText).toContain('Cloudflare');
      expect(guideText).toContain(language === 'en' ? 'from Utilibre' : 'desde Utilibre');
      expect(guideText).not.toMatch(/jsDelivr|githack/);
      for (const letter of ['a', 'b']) {
        const example = await fetch(`${base}/examples/pdf-${language}-${letter}.pdf`);
        expect(example.status).toBe(200);
        expect(example.headers.get('content-type')).toBe('application/pdf');
        expect(example.headers.get('x-robots-tag')).toBe('noindex, nofollow');
        expect(await example.text()).toMatch(/^%PDF-1.4/);
      }
    }
    const { document } = parseHTML(await (await fetch(`${base}/en/qr-codes`)).text());
    expect(document.querySelectorAll('.guide-actions a')).toHaveLength(0);
    expect(document.querySelectorAll('.guide-actions .notice')).toHaveLength(2);
    expect(document.querySelector('#main-content')?.textContent).toContain('does not encrypt');
  });

  it('keeps searches out of indexing and caches while making filtering work without JavaScript', async () => {
    for (const query of ['?q=pdf', '?group=files', '?view=all']) {
      const response = await fetch(`${base}/en/${query}`);
      const { document } = parseHTML(await response.text());
      expect(response.headers.get('x-robots-tag')).toBe('noindex, follow');
      expect(response.headers.get('cache-control')).toBe('no-store, no-transform');
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${origin}/en/`);
      expect(document.getElementById('public-structured-data')).toBeNull();
      if (query === '?q=pdf') {
        expect([...document.querySelectorAll('[data-catalog-id]')].map(e => e.getAttribute('data-catalog-id')).sort()).toEqual(['bentopdf', 'openresume']);
      }
      if (query === '?group=files') {
        expect(document.querySelectorAll('[data-catalog-id]').length).toBe(4);
        expect(document.querySelector('[data-catalog-id="openresume"]')).not.toBeNull();
        expect(document.querySelector('[data-catalog-id="opentimestamps"]')).not.toBeNull();
      }
    }
    const response = await fetch(`${base}/en/?q=${encodeURIComponent('"><script>alert(1)</script>')}`);
    const html = await response.text();
    const { document } = parseHTML(html);
    expect(document.querySelectorAll('script:not([src]):not([type="application/json"])')).toHaveLength(0);
    expect(document.querySelector('input[name="q"]')?.getAttribute('value')).toBe('"><script>alert(1)</script>');
    expect((await (await fetch(`${base}/en/`)).text())).not.toContain('alert(1)');
  });

  it('preserves genuine 404s, excludes internal build files and redirects only known aliases', async () => {
    for (const path of ['/en/not-real', '/es/no-existe', '/not-a-locale']) {
      const response = await fetch(`${base}${path}`);
      const { document } = parseHTML(await response.text());
      expect(response.status).toBe(404);
      expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(document.querySelector('link[rel="canonical"]')).toBeNull();
      expect(document.getElementById('public-structured-data')).toBeNull();
      const language = document.documentElement.lang;
      const recovery = document.querySelector('.not-found-page');
      expect(recovery?.querySelectorAll('h1')).toHaveLength(1);
      expect(recovery?.querySelector('.not-found-code')?.textContent).toBe('404');
      expect(recovery?.querySelector('.not-found-aside')?.textContent?.trim()).toBeTruthy();
      expect(recovery?.querySelectorAll('.guide-actions a')).toHaveLength(2);
      expect(recovery?.querySelector('.guide-actions a')?.getAttribute('href')).toBe(`/${language}/`);
      expect(recovery?.querySelector('.guide-actions a:last-child')?.getAttribute('href')).toBe(language === 'es' ? '/es/guias' : '/en/guides');
    }
    for (const path of ['/page-metadata.json', '/%70age-metadata.json', '//page-metadata.json', '/server-built/render.mjs']) expect((await fetch(base + path)).status).toBe(404);
    for (const [path, destination] of [['/en', '/en/'], ['/es', '/es/'], ['/en/privacy/', '/en/privacy'], ['/es/support', '/es/apoyar'],
      ['/es/your-data/', '/es/tus-datos'], ['/es/security?from=old', '/es/seguridad?from=old'], ['/index.html', '/']]) {
      const response = await fetch(base + path, { redirect: 'manual' });
      expect(response.status).toBe(308);
      expect(response.headers.get('location')).toBe(destination);
    }
    const head = await fetch(`${base}/en/`, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
  });
});
