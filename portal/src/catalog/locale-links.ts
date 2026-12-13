import type { Language } from '../i18n';

/** Liberapay publishes these language-specific hosts for the same recipient. */
export function localizedSupportUrl(base: string, language: Language): string {
  const url = new URL(base);
  if (['liberapay.com', 'en.liberapay.com', 'es.liberapay.com'].includes(url.hostname)) {
    url.hostname = `${language}.liberapay.com`;
  }
  return url.href;
}

/** Verified against deployed upstream versions, not guessed universal lang parameters. */
export function localizedServiceUrl(id: string, base: string, language: Language, path?: string): string {
  const url = new URL(path ?? base, base);
  if (id === 'openresume' && (!path || path === '/resume-builder')) {
    url.pathname = language === 'es' ? '/es/resume-builder' : '/resume-builder';
  } else if (id === 'librespeed') {
    url.pathname = language === 'es' ? '/es.html' : '/';
  } else if (['one-file-core', 'tiddlywiki'].includes(id) && (!path || path === `/apps/${id}/`)) {
    url.pathname = `/apps/${id}/${language === 'es' ? 'es/' : ''}`;
  } else if (id === 'livecodes' && !path) {
    url.pathname = language === 'es' ? '/es/' : '/';
  } else if (id === 'jupyterlite') {
    url.pathname = language === 'es' ? '/es/lab/index.html' : '/lab/index.html';
    url.search = new URLSearchParams({ path: language === 'es' ? 'Empeza-aqui.ipynb' : 'Start-here.ipynb' }).toString();
  } else if (id === 'priviblur' && !path) {
    url.pathname = '/settings/restore';
    // Upstream requires all boolean preferences even for a language change.
    url.search = new URLSearchParams({ language: language === 'es' ? 'es' : 'en_US', theme: 'auto', expand_posts: 'off', version: '1' }).toString();
  } else if (id === 'rallly' && !path) {
    url.pathname = '/utilibre-language';
    url.search = new URLSearchParams({ lang: language }).toString();
    url.hash = '';
  } else if (id === 'bentopdf') {
    url.pathname = url.pathname.replace(/^\/(en|es)(?=\/|$)/, '');
    // English pages are at the root; this release has no /en directory.
    url.pathname = `${language === 'es' ? '/es' : ''}${url.pathname || '/'}`;
  } else if (id === 'omnitools' || id === 'ntfy' || id === 'excalidraw') {
    url.searchParams.set('lng', language);
  } else if (['drawio', 'qr-offline', 'zip-manager', 'minipaint', 'svgedit', 'markmap', 'wbo'].includes(id)) {
    url.searchParams.set('lang', language);
  } else if (id === 'translite' && !path) {
    // Native translation target, not a claim that the interface is localized.
    url.searchParams.set('tl', language);
  } else if (id === 'reactive-resume') {
    url.searchParams.set('locale', language === 'es' ? 'es-ES' : 'en-US');
  } else if (['vert', 'ittools', 'yopass', 'pairdrop', 'uptime-kuma', 'penpot', 'pollaris', 'safetwitch'].includes(id) && !path) {
    url.pathname = '/utilibre-language.html';
    url.search = new URLSearchParams({ lang: language }).toString();
    url.hash = '';
  }
  return url.href;
}
