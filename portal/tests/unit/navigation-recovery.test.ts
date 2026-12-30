import { portalDom, property } from './portal-dom';
import { describe, expect, it, vi } from 'vitest';
import { preferredLanguage, translate } from '../../src/i18n';
import { shareFragment, toolkitKey } from '../../src/utilities/toolkits';

const config = {
  projectName: 'Utilibre', publicPortalOrigin: 'https://portal.example',
  defaultLanguage: 'en', publicFormsUrl: 'https://forms.example/',
  sourceCodeUrl: 'https://code.example/project', contactUrl: 'https://contact.example/',
  enabledServices: ['liberaforms'], listedServices: [],
};
const recoveryKey = 'portal.stale-chunk-reload';

const setup = (path = '/en/about') => portalDom(config, path);

describe('navigation across deployments and slow loads', () => {
  it('tries only one automatic reload per failing path until a page renders successfully', async () => {
    const { location, follow } = setup();
    await import('../../src/main');
    const fail = () => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    expect(fail()).toBe(false);
    expect(sessionStorage.getItem(recoveryKey)).toBe('/en/about');
    expect(fail()).toBe(false);
    expect(location.reload).toHaveBeenCalledTimes(1);
    follow('/en/privacy');
    await vi.waitFor(() => expect(sessionStorage.getItem(recoveryKey)).toBeNull());
    fail();
    expect(sessionStorage.getItem(recoveryKey)).toBe('/en/privacy');
    expect(location.reload).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])('honors an early skip link with server-rendered main present = %s', async initial => {
    const { document, focus, scroll } = setup();
    document.getElementById('public-page-config')!.remove();
    const app = document.getElementById('app')!;
    if (initial) app.innerHTML = '<main id="main-content" tabindex="-1"></main>';
    const before = app.firstElementChild;
    const skip = document.querySelector<HTMLAnchorElement>('.skip-link')!;
    vi.mocked(fetch).mockImplementationOnce(async () => {
      skip.click();
      return Response.json(config);
    });
    await import('../../src/main');
    const main = document.querySelector('main')!;
    expect(main).not.toBe(before);
    expect(focus.mock.contexts).toEqual(initial ? [before, main] : [main]);
    expect(scroll).toHaveBeenLastCalledWith({ block: 'start' });
    skip.click();
    expect(focus.mock.contexts.at(-1)).toBe(main);
    expect(focus).toHaveBeenCalledTimes(initial ? 3 : 2);
    expect(history.pushState).not.toHaveBeenCalled();
  });

  it('keeps focus on the newest route and handles only owned anchors', async () => {
    const { document, follow, focus, history, location } = setup();
    await import('../../src/main');
    for (const link of ['https://elsewhere.example/', '/download', '#:~:text=About']) {
      expect(follow(link)).toBe(false);
    }
    expect(follow('#main-content', 'skip-link')).toBe(false);
    expect(history.pushState).not.toHaveBeenCalled();
    const target = document.querySelector('main h1')!;
    target.id = 'café';
    expect(follow('#caf%C3%A9')).toBe(true);
    expect(focus.mock.contexts.at(-1)).toBe(target);
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    follow('#missing');
    follow('#%ZZ');
    expect(focus).toHaveBeenCalledTimes(1);

    // Both render promises are pending when the second navigation starts.
    follow('/es/acerca');
    follow('/en/privacy');
    await vi.waitFor(() => expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(location.href));
    expect(document.documentElement.lang).toBe('en');
    expect(focus).toHaveBeenCalledTimes(2);
    expect(focus.mock.contexts.at(-1)).toBe(document.getElementById('main-content'));
  });

  it('replaces a toolkit preview on in-page navigation and browser hash changes without saving it', async () => {
    const { document, follow, location } = setup('/en/my-utilibre');
    await import('../../src/main');
    const fragment = (label: string) => shareFragment({ id: 'group', label, tools: ['opentimestamps'] }, 'en');
    const label = () => document.querySelector('.toolkit-shared h3')?.textContent;
    const picker = document.querySelector('#toolkit-collection')!;
    follow(fragment('First'));
    await vi.waitFor(() => expect(label()).toBe('First'));
    expect(document.querySelector('#toolkit-collection')).toBe(picker);
    location.hash = fragment('Second');
    window.dispatchEvent(new Event('popstate'));
    const preview = document.querySelector('.toolkit-shared h3');
    window.dispatchEvent(new Event('hashchange'));
    await vi.waitFor(() => expect(label()).toBe('Second'));
    expect(document.querySelector('.toolkit-shared h3')).toBe(preview);
    const switcher = () => document.querySelector('.language-switch a[lang=es]')?.getAttribute('href');
    expect(switcher()).toBe('/es/mi-utilibre' + location.hash);
    follow('#main-content');
    expect(document.querySelector('.toolkit-shared')?.textContent).toBe('');
    expect(switcher()).toBe('/es/mi-utilibre');
    follow('#collection=invalid');
    expect(document.querySelector('.toolkit-shared h2')?.textContent).toBe('Invalid shared collection');
    expect(switcher()).toBe('/es/mi-utilibre');
    document.querySelector<HTMLButtonElement>('.toolkit-shared button')!.click();
    expect(location.hash).toBe('');
    expect(document.querySelector('#toolkit-collection')).toBe(picker);
    location.pathname = '/es/mi-utilibre';
    location.hash = fragment('Third');
    window.dispatchEvent(new Event('popstate'));
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('es'));
    expect(label()).toBe('Third');
    expect(document.querySelector('#toolkit-collection')).not.toBe(picker);
    expect(localStorage.getItem(toolkitKey)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('requires an application root', async () => {
    const { document } = setup();
    document.getElementById('app')!.remove();
    await expect(import('../../src/main')).rejects.toThrow('Missing application root');
  });
});

describe('language, theme and menu preferences', () => {
  it('chooses a saved language before matching browser preferences and falls back for unsupported languages', () => {
    setup();
    localStorage.setItem('portal.language', 'en');
    expect(preferredLanguage()).toBe('en');
    localStorage.setItem('portal.language', 'unrecognized');
    expect(preferredLanguage()).toBe('es');
    vi.stubGlobal('navigator', { languages: ['pt', 'EN-us'] });
    expect(preferredLanguage('es')).toBe('en');
    vi.stubGlobal('navigator', { languages: ['pt'] });
    expect(preferredLanguage('es')).toBe('es');
  });

  it('uses replaceState on the root, keeps the user’s language choice and isolates footer handoffs', async () => {
    const { document, history, location } = setup('/');
    await import('../../src/main');
    expect(history.replaceState).toHaveBeenCalledWith({}, '', '/es/');
    expect(history.pushState).not.toHaveBeenCalled();
    document.querySelector<HTMLAnchorElement>('.language-switch a[lang=en]')!.click();
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(localStorage.getItem('portal.language')).toBe('en');
    expect(location.pathname).toBe('/en/');
    for (const url of [config.contactUrl, config.sourceCodeUrl, 'https://forms.example/feedback']) {
      const link = document.querySelector<HTMLAnchorElement>(`footer a[href="${url}"]`)!;
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener noreferrer');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the menu, theme and recovery usable without storage and clears a stale canonical on unknown URLs', async () => {
    const { document, location } = setup('/unknown');
    const denied = () => { throw new Error('Storage unavailable'); };
    const storage = { getItem: denied, setItem: denied, removeItem: denied };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', storage);
    document.head.innerHTML = '<link rel="canonical" href="https://portal.example/en/">';
    await import('../../src/main');
    expect(document.querySelector('.not-found-code')?.textContent).toBe('404');
    expect(document.querySelector('link[rel=canonical]')).toBeNull();
    expect(document.documentElement.lang).toBe('es');
    const toggle = document.querySelector<HTMLButtonElement>('.menu-toggle')!;
    property(toggle, 'ariaExpanded', { get: () => toggle.getAttribute('aria-expanded') });
    for (const open of [true, false]) {
      toggle.click();
      expect(toggle.getAttribute('aria-expanded')).toBe(String(open));
      expect(document.getElementById('main-navigation')?.dataset.open).toBe(String(open));
      expect(toggle.textContent).toBe(translate('es', open ? 'nav.close' : 'nav.menu'));
    }
    const theme = document.querySelector<HTMLButtonElement>('.theme-toggle')!;
    for (const next of ['light', 'dark', 'system'] as const) {
      theme.click();
      expect(theme.getAttribute('aria-label')).toContain(translate('es', `theme.${next}`));
      expect(document.documentElement.dataset.theme).toBe(next === 'system' ? undefined : next);
    }
    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    expect(location.reload).not.toHaveBeenCalled();
    expect(document.querySelector('#chunk-recovery button')?.textContent).toBe('Volver a cargar');
    document.querySelector<HTMLButtonElement>('#chunk-recovery button')!.click();
    expect(location.reload).toHaveBeenCalledOnce();
    document.querySelector<HTMLAnchorElement>('.language-switch a[lang=en]')!.click();
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('en'));
  });
});

it.each(['read','write','ignored'])('keeps repeated failures manual when guard %s fails', async failure => {
  const { location, document } = setup();
  const fail = () => { throw Error('denied'); };
  vi.stubGlobal('sessionStorage', {
    getItem: failure === 'read' ? fail : () => null,
    setItem: failure === 'write' ? fail : vi.fn(), removeItem: vi.fn(),
  });
  await import('../../src/main');
  for(let i=0;i<3;i++)window.dispatchEvent(new Event('vite:preloadError',{cancelable:true}));
  expect(location.reload).not.toHaveBeenCalled();
  expect(document.querySelectorAll('#chunk-recovery button')).toHaveLength(1);
  document.querySelector<HTMLButtonElement>('#chunk-recovery button')!.click();
  expect(location.reload).toHaveBeenCalledOnce();
});

it('carries a failed boot guard across fresh module instances until a successful boot', async () => {
  const values = new Map<string,string>();
  const durable = {
    getItem: (key:string) => values.get(key) ?? null,
    setItem: (key:string,value:string) => { values.set(key,value); },
    removeItem: (key:string) => { values.delete(key); },
  };
  try {
    for (let boot=0;boot<3;boot++) {
      vi.resetModules();
      const { location, document } = setup();
      vi.stubGlobal('sessionStorage',durable);
      vi.doMock('../../src/pages/pages',()=>({renderPage:()=>{
        window.dispatchEvent(new Event('vite:preloadError',{cancelable:true}));
        throw Error('unavailable chunk');
      }}));
      await expect(import('../../src/main')).rejects.toThrow('unavailable chunk');
      expect(location.reload).toHaveBeenCalledTimes(boot===0?1:0);
      if(boot>0)expect(document.querySelector('#chunk-recovery button')?.textContent).toBe('Reload page');
    }
  } finally {
    vi.doUnmock('../../src/pages/pages');
    vi.resetModules();
  }
  setup();
  vi.stubGlobal('sessionStorage',durable);
  await import('../../src/main');
  expect(values.has(recoveryKey)).toBe(false);
});
