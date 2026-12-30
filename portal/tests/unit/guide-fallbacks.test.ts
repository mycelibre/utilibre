import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogEntry } from '../../src/catalog/catalog';
import { loadPublicConfig, type PublicConfig } from '../../src/config';
import { translate, type TranslationKey } from '../../src/i18n';
import { practicalGuidePath as indexPath } from '../../src/pages/guide-index';
import { pageMeta, renderPage } from '../../src/pages/pages';
import { practicalGuidePath } from '../../src/pages/practical-guide-data';

const en = (key: TranslationKey) => translate('en', key);
const es = (key: TranslationKey) => translate('es', key);

async function setup(options: Partial<PublicConfig> = {}) {
  const { document, window: dom } = parseHTML('<!doctype html><html><body><script id="public-page-config" type="application/json"></script></body></html>');
  document.querySelector('script')!.textContent = JSON.stringify({
    publicPortalOrigin: 'https://portal.example', contactUrl: 'https://contact.example/',
    publicFormsUrl: 'https://forms.example/', publicQrToolsUrl: 'https://qr.example/',
    enabledServices: [], listedServices: [], ...options,
  });
  vi.stubGlobal('document', document);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected request')));
  return { dom, config: await loadPublicConfig() };
}

afterEach(() => vi.unstubAllGlobals());

describe('guide discovery and fallback routes', () => {
  it('announces the English filtered result count and restores the list without a request', async () => {
    const { dom, config } = await setup();
    const main = await renderPage({ page: 'guides', language: 'en' }, config, en);
    const input = main.querySelector<HTMLInputElement>('#guide-search')!;
    const clear = main.querySelector<HTMLButtonElement>('.guide-index-search button')!;
    const count = main.querySelector('.guide-index-search [role="status"]')!;
    const visible = () => [...main.querySelectorAll<HTMLElement>('[data-guide-id]')].filter(row => !row.hidden);
    const initial = visible();
    const search = (query: string) => {
      input.value = query;
      input.dispatchEvent(new dom.Event('input'));
    };
    expect(clear.disabled).toBe(true);
    expect(count.textContent).toBe(initial.length + ' guides');
    search('OpenTimestamps');
    expect(count.textContent).toBe('1 guide');
    expect(visible().map(row => row.dataset.guideId)).toEqual(['opentimestamps']);
    search('zzz-no-such-workflow');
    expect(count.textContent).toContain('No matches');
    expect(visible()).toHaveLength(0);
    expect(clear.disabled).toBe(false);
    clear.click();
    expect(input.value).toBe('');
    expect(visible().map(row => row.dataset.guideId)).toEqual(initial.map(row => row.dataset.guideId));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps samples and privacy information when the tool is offline and warns about a public contact channel', async () => {
    const { config } = await setup();
    const guide = await renderPage({ language: 'es', page: 'guide', guideId: 'scan' }, config, es);
    expect(guide.querySelector('.guide-actions a[target="_blank"]')).toBeNull();
    expect(guide.querySelector('.guide-actions .notice')?.textContent).toContain('no disponible por ahora');
    expect(guide.querySelector('#practice a[download]')).toBeTruthy();
    expect(guide.querySelector('.privacy-answers')).toBeTruthy();
    expect(guide.querySelector('a[href="#problem-report"]')?.textContent).toBe('Algo no funciona');
    expect(guide.querySelector('#problem-report a')?.getAttribute('href')).toBe(config.contactUrl);
    expect(guide.querySelector('#problem-report')?.textContent).toContain('puede ser público');
    expect(guide.querySelector('a[href*="forms.example"]')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('prefers the private report form on both practical and task guides when available', async () => {
    const { config } = await setup({ enabledServices: ['liberaforms', 'bentopdf'], publicPdfUrl: 'https://pdf.example/' });
    const english = await renderPage({ language: 'en', page: 'guide', guideId: 'transfer' }, config, en);
    const spanish = await renderPage({ language: 'es', page: 'pdf' }, config, es);
    for (const main of [english, spanish]) {
      expect(main.querySelector('header a[href="#problem-report"]')).toBeTruthy();
      const report = main.querySelector('#problem-report a')!;
      expect(report.getAttribute('href')).toBe('https://forms.example/feedback');
      expect(report.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(spanish.querySelector('.guide-actions a')?.getAttribute('href')).toBe('https://pdf.example/es/merge-pdf.html');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('launches only enabled QR providers and shares the same locale with the offline preparation link', async () => {
    const { config } = await setup({ enabledServices: ['qr-offline'], publicQrUrl: 'https://other.example/' });
    const qr = await renderPage({ language: 'en', page: 'qr' }, config, en);
    const offline = await renderPage({ language: 'en', page: 'offline' }, config, en);
    expect(qr.querySelector('.guide-actions .notice')?.textContent).toContain('Mini QR');
    expect(qr.querySelector('a[href*="other.example"]')).toBeNull();
    expect(qr.querySelector('header a[href="#problem-report"]')?.textContent).toBe('Something is not working');
    for (const main of [qr, offline]) {
      const button = main.querySelector('a.button')!;
      expect(button.getAttribute('href')).toBe('https://qr.example/?lang=en');
      expect(button.getAttribute('target')).toBe('_blank');
      expect(button.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('uses the localized guide index for stale links and keeps missing detail pages out of search', async () => {
    const { config } = await setup();
    for (const language of ['en', 'es'] as const) {
      const t = language === 'en' ? en : es;
      const path = language === 'en' ? '/en/guides' : '/es/guias';
      expect(practicalGuidePath('retired', language)).toBe(path);
      expect(indexPath('retired', language)).toBe(path);
      for (const route of [
        { page: 'guide', guideId: 'retired', language },
        { page: 'collection', collectionId: 'retired', language },
        { page: 'tool', toolId: 'retired', language },
      ] as const) {
        expect(pageMeta(route, config, t)).toMatchObject({ title: t('common.notFound.title'), robots: 'noindex,nofollow' });
      }
      const router = catalogEntry('private-router')!;
      expect(pageMeta({ page: 'tool', toolId: router.id, language }, config, t)).toEqual({
        title: router.name[language], description: router.description[language], robots: 'noindex,nofollow',
      });
    }
  });

  it('allows manual sharing without a clipboard and copies a clean Spanish link when permission is available', async () => {
    const { config } = await setup();
    vi.stubGlobal('navigator', {});
    const manual = await renderPage({ page: 'collection', collectionId: 'documents', language: 'en' }, config, en);
    const input = manual.querySelector<HTMLInputElement>('input[type="url"]')!;
    input.select = vi.fn();
    manual.querySelector<HTMLButtonElement>('button')!.click();
    expect(input.select).toHaveBeenCalledOnce();
    expect(input.parentElement!.hidden).toBe(false);
    expect(input.value).toBe('https://portal.example/en/collections/documents-and-applications');
    expect(manual.querySelector('[role="status"]')?.textContent).toContain('manually');
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const spanish = await renderPage({ page: 'collection', collectionId: 'documents', language: 'es' }, config, es);
    expect(spanish.querySelector('a[href="https://contact.example/"]')).toBeTruthy();
    spanish.querySelector<HTMLButtonElement>('button')!.click();
    await vi.waitFor(() => expect(spanish.querySelector('[role="status"]')?.textContent).toBe('Enlace copiado.'));
    expect(writeText).toHaveBeenCalledExactlyOnceWith('https://portal.example/es/colecciones/documentos-y-tramites');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('partial service configuration', () => {
  it('normalizes old pilot bookmarks and unfiltered term searches to the full catalogue', async () => {
    const { config } = await setup();
    const route = { page: 'home', language: 'es' } as const;
    const pilots = await renderPage(route, config, es, new URLSearchParams('view=pilots'));
    expect(pilots.querySelector('.catalog-ledger-code')?.textContent).toBe('TODO');
    const search = await renderPage(route, config, es, new URLSearchParams('q=opentimestamps'));
    for (const page of [pilots, search]) {
      expect(page.querySelector('.catalog-views [aria-current]')?.textContent).toBe(es('home.catalog.all'));
      expect(page.querySelector('a[href="/ots/es.html"]')).toBeTruthy();
    }
    const tools = await renderPage({ ...route, page: 'tools' }, config, es);
    expect(tools.querySelectorAll('.catalog-ledger-list:empty')).toHaveLength(0);
    expect(tools.querySelector('a[href="/ots/es.html"]')).toBeTruthy();
  });

  it('keeps Redlib disclosures in sync with availability and omits unavailable source bundles', async () => {
    const { config } = await setup({ publicRedditUrl: 'https://reader.example/' });
    const route = { page: 'privacy', language: 'en' } as const;
    const disabled = await renderPage(route, config, en);
    const enabled = await renderPage(route, { ...config, enabledServices: ['redlib'] }, en);
    expect(disabled.textContent).toContain(en('privacy.redlib.disabled'));
    expect(enabled.textContent).not.toContain(en('privacy.redlib.disabled'));
    expect(enabled.textContent).toContain(en('privacy.redlib.challenge.body'));
    expect(enabled.textContent).toContain(en('privacy.redlib.logs.body'));
    const software = await renderPage({ ...route, page: 'software' }, config, en);
    expect(software.querySelector('a[href*="/utilibre-source/"]')).toBeNull();
    expect(software.querySelector('a[href="/legal/THIRD_PARTY_NOTICES.txt"]')).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps a listed-only service unavailable and drops stale health information on a null response', async () => {
    const { config } = await setup({
      publicSearchUrl: 'https://search.example/', enabledServices: ['searxng'], listedServices: ['redlib'],
    });
    const checkedAt = new Date().toISOString();
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ checkedAt, services: [
        { id: 'searxng', status: 'operational', checkedAt }, { id: 'redlib', status: 'operational', checkedAt },
      ] }))
      .mockResolvedValueOnce(Response.json(null));
    const status = await renderPage({ page: 'status', language: 'es' }, config, es);
    await vi.waitFor(() => expect(status.querySelector('.status-operational')).toBeTruthy());
    expect(status.querySelector('.status-not-deployed')?.parentElement?.textContent).toContain('Redlib');
    status.querySelector('button')!.click();
    await vi.waitFor(() => expect(status.querySelector('.status-unknown')).toBeTruthy());
    expect(status.querySelector('.status-operational')).toBeNull();
    expect(status.querySelector('.status-message')?.textContent).toContain(es('status.error'));
    expect(status.querySelector('.status-message')?.textContent).toContain(es('status.checked'));
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

it('lists build tools at the versions pinned in the portal lockfile', async () => {
  const { config } = await setup();
  const software = await renderPage({ page: 'software', language: 'en' }, config, en);
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  for (const name of ['Vite', 'TypeScript']) {
    const card = [...software.querySelectorAll('article')].find(item => item.querySelector('h3')?.textContent === name);
    expect(card?.querySelector('p')?.textContent).toMatch(`${packages['node_modules/' + name.toLowerCase()].version} ·`);
  }
});

describe('Yopass version evidence', () => {
  for (const language of ['en', 'es'] as const) {
    it(`distinguishes Yopass server and web sources in ${language}`, async () => {
      const t = language === 'es' ? es : en;
      const { config } = await setup({
        enabledServices: ['yopass'], publicSecretUrl: 'https://secret.example/', publicPdfUrl: 'https://pdf.example/',
      });
      const transparency = await renderPage({ page: 'transparency', language }, config, t);
      const software = await renderPage({ page: 'software', language }, config, t);
      const card = [...software.querySelectorAll('article')].find(item => item.querySelector('h3')?.textContent === 'Yopass');
      const label = language === 'es'
        ? 'Servidor 17.1.0 · Interfaz web 17.1.0-p1'
        : 'Server 17.1.0 · Web interface 17.1.0-p1';
      const details = transparency.querySelector('#privacy-yopass');
      expect(details?.textContent).toContain(label);
      const privacy = await renderPage({ page: 'privacy', language }, config, t);
      const row = privacy.querySelector('.retention-table a[href$="#privacy-yopass"]')?.closest('tr');
      for (const section of [details, row]) {
        expect(section?.textContent).toContain(language === 'es' ? 'antes de enviártelo' : 'before sending it to you');
        expect(section?.textContent).toContain(language === 'es' ? 'una hora' : 'one hour');
        expect(section?.textContent).toContain(language === 'es' ? 'hasta 60 segundos' : 'up to 60 seconds');
        expect(section?.textContent).toContain(language === 'es' ? 'ni la clave' : 'nor its decryption key');
      }
      expect(card?.textContent).toContain(label);
      expect(card?.querySelector('a[href="https://github.com/jhaals/yopass/tree/2949e4718a0c8274f2ceaf62da89726b448aab75"]')).toBeTruthy();
      expect(card?.querySelector('.software-modification')?.textContent).toBe(t('software.modified'));
      const source = card?.querySelector('a[href="https://pdf.example/utilibre-source/yopass-17.1.0-utilibre-source.tar.gz"]');
      expect(source?.textContent).toContain(language === 'es' ? 'servidor y de la interfaz web' : 'server and web interface');
      const withoutHost = await renderPage({ page: 'software', language }, { ...config, publicPdfUrl: '' }, t);
      expect(withoutHost.querySelector('a[href*="yopass-17.1.0"]')).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    });
  }
});
