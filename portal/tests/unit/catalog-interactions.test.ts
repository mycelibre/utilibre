import { parseHTML } from 'linkedom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalog, catalogEntry } from '../../src/catalog/catalog';
import { accountRecoveryText, verificationText } from '../../src/catalog/guidance';
import { retiredAccounts } from '../../src/catalog/existing-sign-in';
import { renderCatalogRow } from '../../src/components/catalog-ledger';
import { renderFooter, renderHeader } from '../../src/components/shell';
import { loadPublicConfig } from '../../src/config';
import { translate, type TranslationKey } from '../../src/i18n';
import { pageMeta, renderPage } from '../../src/pages/pages';
import { emptyToolkit, parseToolkit, toolkitKey } from '../../src/utilities/toolkits';

const origin = 'https://portal.example';
const en = (key: TranslationKey) => translate('en', key);
const es = (key: TranslationKey) => translate('es', key);

async function setup() {
  const { document, window: dom } = parseHTML('<!doctype html><html><body><script id="public-page-config" type="application/json"></script></body></html>');
  const location = new URL('/en/?group=reading&view=accounts#catalog', origin);
  const replaceState = vi.fn();
  const values = new Map<string, string>();
  const providers = catalog.filter(entry => entry.kind === 'service' && entry.configUrlKey);
  document.querySelector('script')!.textContent = JSON.stringify({
    ...Object.fromEntries(providers.map(entry => [entry.configUrlKey, 'https://' + entry.id + '.example/'])),
    enabledServices: providers.map(entry => entry.serviceId ?? entry.id),
    publicPortalOrigin: origin, publicPdfUrl: 'https://pdf.example/', publicMumbleUrl: 'mumble://voice.example/',
    publicFormsUrl: 'https://forms.example/', supportUrl: 'https://liberapay.com/example/',
    contactUrl: 'https://contact.example/', sourceCodeUrl: 'https://source.example/',
  });
  vi.stubGlobal('navigator', {locks: {request: (_key: string, run: () => void) => Promise.resolve(run())}});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  vi.stubGlobal('window', {
    location, history: { state: { source: 'catalog' }, replaceState },
    requestAnimationFrame: (fn: FrameRequestCallback) => setTimeout(() => fn(0), 16),
    cancelAnimationFrame: clearTimeout, clearTimeout, setTimeout,
  });
  vi.stubGlobal('document', document);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected request')));
  return { document, dom, values, location, replaceState, config: await loadPublicConfig() };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('catalogue discovery', () => {
  it('waits for composition, clears stale filters and synchronizes both language links without pushing history', async () => {
    vi.useFakeTimers();
    const { document, dom, location, replaceState, config } = await setup();
    const route = { page: 'home', language: 'en' } as const;
    const onLanguage = vi.fn();
    const header = renderHeader(route, config, en, { interactive: true, hash: location.hash, onLanguage });
    // Browser anchors expose absolute hrefs. LinkeDOM returns literal attributes.
    for (const link of header.querySelectorAll<HTMLAnchorElement>('.language-switch a')) {
      link.href = new URL(link.href, origin).href;
    }
    const main = await renderPage(route, config, en, location.searchParams);
    document.body.append(header, main);
    const input = main.querySelector<HTMLInputElement>('#catalog-query')!;
    const currentGroup = '.task-index-list [aria-current]';
    expect(main.querySelector(currentGroup)?.textContent).toContain(en('discovery.reading'));
    input.value = 'unmatched-zzz';
    input.dispatchEvent(new dom.Event('input'));
    input.dispatchEvent(new dom.Event('compositionstart'));
    input.dispatchEvent(Object.assign(new dom.Event('input'), { isComposing: true }));
    vi.advanceTimersByTime(400);
    expect(main.querySelector(currentGroup)).toBeTruthy();
    expect(replaceState).not.toHaveBeenCalled();

    input.dispatchEvent(new dom.Event('compositionend'));
    vi.advanceTimersByTime(16);
    expect(main.querySelector('.catalog-ledger-empty')?.textContent).toBe(en('home.catalog.empty'));
    input.value = '  OpenTimestamps  ';
    input.dispatchEvent(new dom.Event('input'));
    vi.advanceTimersByTime(16);
    expect(main.querySelector('#catalog-query')).toBe(input);
    expect(main.querySelector(currentGroup)).toBeNull();
    expect(main.querySelector('.catalog-views [aria-current]')?.textContent).toBe(en('home.catalog.all'));
    expect(main.querySelector('.catalog-result-count')?.textContent).toBe('1 ' + en('home.catalog.oneResult'));
    expect(main.querySelector('.catalog-ledger-code')?.textContent).toBe('Q');
    expect(main.querySelector('[data-catalog-id="opentimestamps"]')).toBeTruthy();
    const spanish = header.querySelector<HTMLAnchorElement>('a[hreflang="es"]')!;
    expect(spanish.href).not.toContain('OpenTimestamps');
    spanish.click();
    expect(onLanguage).toHaveBeenCalledWith('es');
    vi.advanceTimersByTime(299);
    expect(replaceState).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(replaceState).not.toHaveBeenCalled();

    input.value = '';
    input.dispatchEvent(new dom.Event('input'));
    vi.advanceTimersByTime(16);
    expect(main.querySelector('.catalog-ledger-code')?.textContent).toBe('ALL');
    main.remove();
    vi.advanceTimersByTime(300);
    expect(replaceState).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('distinguishes browser transfers, password clients, pilots, invitations and separate application accounts', async () => {
    const { config } = await setup();
    const tools = await renderPage({ page: 'tools', language: 'en' }, config, en);
    const row = (id: string) => tools.querySelector<HTMLElement>('[data-catalog-id="' + id + '"]')!;
    expect(row('pairdrop').querySelector('.catalog-ledger-flow')?.textContent).toBe(en('home.catalog.note.peerTransfer'));
    expect(row('pairdrop').querySelector('a[href="https://forms.example/feedback"]')).toBeTruthy();
    expect(row('mumble').textContent).toContain('shared password');
    const voice = row('mumble').querySelector('.catalog-ledger-launch')!;
    expect(voice.getAttribute('href')).toBe('mumble://voice.example/');
    expect(voice.hasAttribute('target')).toBe(false);
    expect(row('whisper-web').textContent).toContain('Pilot:');
    expect(verificationText(catalogEntry('whisper-web')!, 'es')).toContain('Piloto');
    expect(row('cryptpad').textContent).toContain('Try as a guest');
    expect(row('rallly').textContent).toContain('Vote: no account');
    expect(row('fmd').textContent).toContain('FMD Android app');
    expect(row('wallabag').textContent).toContain('separate Wallabag account');
    expect(row('galene').textContent).toContain('Request hosting access');
    for (const id of ['cryptpad', 'galene', 'liberaforms']) {
      const url = 'https://pdf.example/utilibre-source/' + id + '-utilibre.tar.gz';
      expect(row(id).querySelector('a[href="' + url + '"]')?.getAttribute('rel')).toBe('noopener noreferrer');
    }
    const services = await renderPage({ page: 'services', language: 'es' }, config, es);
    const forms = services.querySelector('[data-catalog-id="liberaforms"]')!;
    expect(forms.querySelector('.catalog-ledger-flow')?.textContent).toBe(catalogEntry('liberaforms')!.dataFlow.es);
    expect(forms.textContent).toContain('La aprobación es manual');
    const invite = new URL(forms.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')!.href);
    expect(invite.searchParams.get('subject')).toContain('LiberaForms');
    expect(invite.searchParams.get('body')).toContain('No incluyás contraseñas');
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['en', 'es'] as const)('limits account questions to the work that uses shared sign-in (%s)', async language => {
    const { config } = await setup();
    const t = language === 'es' ? es : en;
    const shared = language === 'es'
      ? { actual: 'sincronizar', rallly: 'crear encuestas', vikunja: 'crear proyectos', wishlist: 'crear listas' }
      : { actual: 'sync', rallly: 'create polls', vikunja: 'create projects', wishlist: 'create lists' };
    const question = language === 'es' ? 'cuenta de Utilibre' : 'Utilibre account';
    const warning = language === 'es' ? 'No incluyás contraseñas' : 'Do not include passwords';
    for (const entry of catalog.filter(entry => entry.accountAccess === 'invite-required')) {
      const row = renderCatalogRow(entry, 0, language, config, t);
      const request = row.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')!;
      const body = new URL(request.href).searchParams.get('body')!;
      expect(body, entry.id).toContain(warning);
      expect(body.includes(question), entry.id).toBe(Object.hasOwn(shared, entry.id));
      if (Object.hasOwn(shared, entry.id)) {
        expect(row.querySelector('.catalog-ledger-launch')?.textContent, entry.id).toContain(t('home.catalog.open'));
        expect(request.textContent).toContain(shared[entry.id as keyof typeof shared]);
      }
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['en', 'es'] as const)('shows recovery instead of onboarding on every retired card (%s)', async language => {
    const { config, values } = await setup();
    const t = language === 'es' ? es : en;
    const inventory = await renderPage({ page: 'transparency', language }, config, t);
    for (const id of retiredAccounts.keys()) {
      const entry = catalogEntry(id)!;
      const row = renderCatalogRow(entry, 0, language, config, t, { showSource: true });
      expect(row.querySelector('.catalog-ledger-description')?.textContent, id).toBe(accountRecoveryText(entry, language));
      expect(row.textContent).not.toContain(t('home.catalog.unavailable'));
      expect(row.querySelector('.catalog-ledger-launch, a[href^="mailto:"], a[href*="mi-utilibre"], a[href*="my-utilibre"]')).toBeNull();
      if (entry.help) expect(row.textContent).not.toContain(entry.help[language]);
      expect(row.querySelector('.catalog-ledger-upstream')?.getAttribute('href')).toBe(entry.upstreamSourceUrl);
      expect(row.querySelector('a[href$="#privacy-' + id + '"]')).toBeTruthy();
      const details = inventory.querySelector('#privacy-' + id)!;
      expect(details.querySelector('summary')?.textContent).toContain(language === 'es' ? 'Servicio retirado' : 'Service retired');
      expect(details.textContent).toContain(accountRecoveryText(entry, language));
      expect(details.textContent).toContain(entry.retention[language]);
    }
    expect(values.size).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('preserves local pins on repeated clicks, unavailable storage and full collections', async () => {
    const { config, values } = await setup();
    const render = () => renderCatalogRow(catalogEntry('pairdrop')!, 0, 'en', config, en);
    const pin = (row: HTMLElement) => row.querySelector<HTMLAnchorElement>('a.catalog-save')!;
    const first = render();
    pin(first).click();
    expect(pin(first).textContent).toBe('View in My Utilibre');
    expect(first.querySelector('.catalog-save-status')?.textContent).toContain('only in this browser');
    pin(first).click();
    pin(render()).click();
    expect(parseToolkit(values.get(toolkitKey)!).collections[0]?.tools).toEqual(['pairdrop']);
    const toolkit = emptyToolkit('en');
    toolkit.collections[0]!.tools = Array.from({ length: 64 }, (_, n) => 'tool-' + n);
    for (const [stored, message] of [[JSON.stringify(toolkit), 'Collection full'], ['{', 'Not saved']] as const) {
      values.set(toolkitKey, stored);
      const item = render();
      pin(item).click();
      expect(item.querySelector('.catalog-save-status')?.textContent).toContain(message);
      expect(values.get(toolkitKey)).toBe(stored);
    }
    const disabled = renderCatalogRow(catalogEntry('mumble')!, 0, 'en', { ...config, enabledServices: [] }, en);
    expect(disabled.querySelector('.catalog-ledger-launch')).toBeNull();
    expect(disabled.querySelector('.catalog-ledger-unavailable')?.textContent).toBe(en('home.catalog.unavailable'));
  });

  it('shows shortcuts only for configured reporting and support destinations', async () => {
    const { config } = await setup();
    const route = { page: 'support', language: 'es' } as const;
    const header = renderHeader(route, config, es, { interactive: true });
    header.querySelector<HTMLButtonElement>('button.menu-toggle')!.click();
    expect(header.querySelector('.main-nav')?.getAttribute('data-open')).toBe('true');
    const footer = renderFooter(route, config, es);
    const support = await renderPage(route, config, es);
    expect(support.querySelector('a[href="https://es.liberapay.com/example/"]')).toBeTruthy();
    for (const href of [config.contactUrl, 'https://forms.example/feedback']) {
      expect(footer.querySelector('a[href="' + href + '"]')?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(support.querySelector('a[href="' + href + '"]')).toBeTruthy();
    }
    const software = await renderPage({ ...route, page: 'software' }, config, es);
    expect(software.querySelector('.software-actions a')?.getAttribute('href')).toBe(config.sourceCodeUrl);
    const acceptable = await renderPage({ ...route, page: 'acceptable' }, config, es);
    expect(acceptable.querySelector('a[href="https://contact.example/"]')).toBeTruthy();
    const hidden = { ...config, supportUrl: '' };
    for (const page of ['support', 'not-found'] as const) {
      const missing = await renderPage({ ...route, page }, hidden, es);
      expect(missing.querySelector('.not-found-code')?.textContent).toBe('404');
      expect(missing.querySelector('.guide-actions a')?.getAttribute('href')).toBe('/es/');
      expect(pageMeta({ ...route, page }, hidden, es).robots).toBe('noindex,nofollow');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('explains routine backup limits and exceptions on both localized data pages and cards', async () => {
    const { config } = await setup();
    for (const language of ['en', 'es'] as const) {
      const t = language === 'en' ? en : es;
      const page = await renderPage({ page: 'your-data', language }, config, t);
      const note = page.querySelector('#backups')?.textContent ?? '';
      expect(note).toContain(language === 'en' ? 'exceptions can last longer' : 'excepciones pueden durar más');
      const paused = language === 'en' ? 'Automatic local backup deletion is paused' : 'Pausamos el borrado automático de respaldos locales';
      expect(note).toContain(paused);
      expect(note).not.toMatch(/Seven older copies were held|Siete copias antiguas quedaron pendientes/);
      expect(page.querySelector('#reactive-resume h2')?.textContent).toContain('6.0.0-p1');
      expect(page.querySelector('#freshrss h2')?.textContent).toContain('1.30.4');
      const warning = language === 'en' ? 'The version changed.' : 'La versión cambió.';
      for (const id of ['cryptpad', 'liberaforms']) expect(page.querySelector('#' + id)?.textContent).toContain(warning);
      for (const id of ['reactive-resume', 'freshrss']) expect(page.querySelector('#' + id)?.textContent).not.toContain(warning);
      expect(page.querySelector('#freshrss')?.textContent).toContain('MP3');
      for (const days of [7, 14, 28, 31]) expect(note).toContain(days + (language === 'en' ? ' days' : ' días'));
      for (const id of ['wallabag', 'beaverhabits', 'donetick']) {
        const card = catalog.find(entry => entry.id === id);
        expect(card?.retention?.[language]).toContain(paused);
        expect(card?.retention?.[language]).toContain(language === 'en' ? '31 days' : '31 días');
      }
    }
  });

  it('links account export guidance and abuse reporting without propagating the current URL', async () => {
    const { config } = await setup();
    const data = await renderPage({ page: 'your-data', language: 'en' }, config, en);
    expect(data.textContent).toContain('Reactive Resume');
    const abuse = await renderPage({ page: 'abuse', language: 'en' }, config, en);
    const mail = abuse.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')!;
    expect([...new URL(mail.href).searchParams.keys()]).toEqual(['subject']);
    expect(abuse.querySelector('a[href="/en/security"]')).toBeTruthy();
    const guide = await renderPage({ page: 'guide', language: 'en', guideId: 'opentimestamps' }, config, en);
    expect(guide.querySelector('a[href="/ots/en.html"]')).toBeTruthy();
    const collection = await renderPage({ page: 'collection', language: 'es', collectionId: 'documents' }, config, es);
    expect(collection.querySelector('h1')?.textContent).toBe('Documentos y trámites');
    const unknown = await renderPage({ page: 'tool', language: 'en', toolId: 'missing' }, config, en);
    expect(unknown.querySelector('h1')?.textContent).toBe(en('common.notFound.title'));
    expect(fetch).not.toHaveBeenCalled();
  });
});
