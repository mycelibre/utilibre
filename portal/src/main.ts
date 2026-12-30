import { loadPublicConfig, mastodon, type PublicConfig } from './config';
import { preferredLanguage, setLanguagePreference, translate } from './i18n';
import { renderPage } from './pages/pages';
import { availableRoute, parseRoute, routePath, type Route } from './routes';
import { pageSeo, serializeStructuredData } from './seo';
import { element } from './utilities/dom';
import { installTaskFinder } from './components/task-finder';
import { renderHeader, renderFooter, type Theme } from './components/shell';
import '@fontsource-variable/newsreader/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './styles/main.css';

const staleChunkReloadKey = 'portal.stale-chunk-reload';

// A page left open across a deployment can still reference lazy chunks from the
// previous build. Vite exposes this event specifically so production clients can
// recover after those hashed files have been replaced.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const path = window.location.pathname;
  try {
    if (!document.activeElement?.matches('input, textarea, [contenteditable=true]') && !document.querySelector('.toolkit-workspace')
      && sessionStorage.getItem(staleChunkReloadKey) !== path) {
      sessionStorage.setItem(staleChunkReloadKey, path);
      if (sessionStorage.getItem(staleChunkReloadKey) === path) {
        window.location.reload();
        return;
      }
    }
  } catch { /* Without durable state only an explicit retry is safe. */ }
  if (document.getElementById('chunk-recovery')) return;
  const es = path.startsWith('/es/') || document.documentElement.lang === 'es';
  const notice = element('div', 'notice');
  notice.id = 'chunk-recovery';
  notice.setAttribute('role','alert');
  const retry = element('button','button',es ? 'Volver a cargar' : 'Reload page');
  retry.type = 'button';
  retry.addEventListener('click', () => window.location.reload());
  notice.append(es ? 'No se pudo cargar la página. Guardá tus cambios antes de volver a cargar. '
    : 'This page could not load. Save your changes before reloading. ', retry);
  document.body.prepend(notice);
});

const applicationRoot = document.querySelector<HTMLDivElement>('#app');
if (!applicationRoot) throw new Error('Missing application root');
const app: HTMLDivElement = applicationRoot;
let pendingSkipFocus = false;
let firstRenderComplete = false;

function focusMainContent(main: HTMLElement): void {
  main.focus();
  main.scrollIntoView({ block: 'start' });
}

function focusHashTarget(hash: string): boolean {
  if (!hash.startsWith('#') || hash.length < 2) return false;
  let id: string;
  try { id = decodeURIComponent(hash.slice(1)); } catch { return false; }
  const anchor = document.getElementById(id);
  if (!anchor) return false;
  const summary = anchor.matches('details.inventory-entry') ? anchor.querySelector('summary') : null;
  if (summary) anchor.setAttribute('open', '');
  const target = summary ?? anchor;
  if (target.tabIndex < 0) target.tabIndex = -1;
  // WebKit can clear focus when it follows the initial fragment just before load.
  // Wait for that navigation and respect anyone who already moved elsewhere.
  if (summary && document.readyState !== 'complete') {
    window.addEventListener('load', () => {
      if (summary.isConnected && location.hash === hash && anchor.hasAttribute('open')
        && (document.activeElement === document.body || document.activeElement === anchor)) {
        summary.focus({ preventScroll: true });
      }
    }, { once: true });
  } else {
    target.focus({ preventScroll: true });
  }
  target.scrollIntoView({ block: 'start' });
  return true;
}

// Register this before configuration loading or the first render. A keyboard
// user can reach the skip link while the module is still awaiting configuration,
// and its target does not exist until the application has rendered.
document.querySelector<HTMLAnchorElement>('.skip-link')?.addEventListener('click', (event) => {
  event.preventDefault();
  // SSR makes the target available before configuration finishes. Preserve
  // that user's focus when the initial interactive shell replaces the HTML.
  if (!firstRenderComplete) pendingSkipFocus = true;
  const main = document.querySelector<HTMLElement>('#main-content');
  if (!main) {
    pendingSkipFocus = true;
    return;
  }
  focusMainContent(main);
});

const config: PublicConfig = await loadPublicConfig();
let route = resolveInitialRoute();
let renderSequence = 0;
let fragmentPage: { path: string; refresh: () => void } | undefined;
let activeTheme = savedTheme();
applyTheme(activeTheme);
installTaskFinder(config);
await render();

// Back and Forward can fire both popstate and hashchange for one preview.
// Keep the mounted editor, including drafts that storage could not save.
function refreshFragment(): boolean {
  if (!fragmentPage || fragmentPage.path !== window.location.pathname + window.location.search) return false;
  fragmentPage.refresh();
  return true;
}

window.addEventListener('popstate', () => {
  if (refreshFragment()) return;
  route = availableRoute(
    parseRoute(window.location.pathname) ?? { language: preferredLanguage(config.defaultLanguage), page: 'home' },
    Boolean(config.supportUrl),
  );
  void render(window.location.hash || undefined);
});

window.addEventListener('hashchange', refreshFragment);
document.addEventListener('click', (event) => {
  if (event.defaultPrevented || !(event.target instanceof Element)) return;
  const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
  if (!anchor || anchor.target || anchor.hasAttribute('download') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (anchor.classList.contains('skip-link')) return;
  const destination = new URL(anchor.href, window.location.href);
  if (destination.origin !== window.location.origin) return;
  // Let the browser handle text-fragment navigation; pushState cannot perform
  // its native text matching, highlighting and scrolling.
  if (destination.hash.includes(':~:')) return;
  const parsed = parseRoute(destination.pathname);
  if (!parsed) return;
  if (destination.pathname === window.location.pathname
    && destination.search === window.location.search
    && (destination.hash || fragmentPage)) {
    event.preventDefault();
    history.pushState({}, '', destination.href);
    refreshFragment();
    focusHashTarget(destination.hash);
    return;
  }
  event.preventDefault();
  history.pushState({}, '', destination.href);
  route = availableRoute(parsed, Boolean(config.supportUrl));
  void render(destination.hash || '#main-content');
});

function resolveInitialRoute(): Route {
  const parsed = parseRoute(window.location.pathname);
  if (parsed) return availableRoute(parsed, Boolean(config.supportUrl));
  const language = preferredLanguage(config.defaultLanguage);
  if (window.location.pathname !== '/') return { language, page: 'not-found' };
  const destination = routePath('home', language);
  history.replaceState({}, '', destination);
  return { language, page: 'home' };
}

async function render(focusAfter?: string): Promise<void> {
  fragmentPage = undefined;
  const sequence = ++renderSequence;
  const routeSnapshot = { ...route };
  const t = (key: Parameters<typeof translate>[1]) => translate(routeSnapshot.language, key);
  const page = await renderPage(routeSnapshot, config, t, new URLSearchParams(window.location.search));
  if (sequence !== renderSequence) return;
  document.documentElement.lang = routeSnapshot.language;
  document.querySelector<HTMLElement>('.skip-link')!.textContent = t('a11y.skip');
  // Only a known public disclosure can follow a visitor to the other language.
  const hash = window.location.hash;
  const privacyHash = routeSnapshot.page === 'transparency' && /^#privacy-[a-z0-9-]+$/.test(hash)
    && page.querySelector('details' + hash) ? hash : '';
  const shell = element('div', 'site-shell');
  shell.append(renderHeader(routeSnapshot, config, t, {
    theme: activeTheme, search: window.location.search, hash: privacyHash, interactive: true,
    onLanguage: setLanguagePreference,
    onTheme: (next) => {
      activeTheme = next;
      try { localStorage.setItem('portal.theme', next); } catch { /* Optional local preference. */ }
      applyTheme(next);
    },
  }), page, renderFooter(routeSnapshot, config, t));
  const searchLabel = page.querySelector('.catalog-search label');
  if (searchLabel && typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function') {
    const row = element('div', 'search-caption');
    const trigger = element('button', 'open-task-finder', routeSnapshot.language === 'es' ? 'Acceso rápido' : 'Quick actions');
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
    trigger.append(' ', element('kbd', '', 'Ctrl K'));
    searchLabel.replaceWith(row);
    row.append(searchLabel, trigger);
  }
  app.replaceChildren(shell);
  if (page.refreshFragment) {
    fragmentPage = { path: window.location.pathname + window.location.search, refresh: page.refreshFragment };
    refreshFragment();
  }
  firstRenderComplete = true;
  document.getElementById('chunk-recovery')?.remove();
  try { sessionStorage.removeItem(staleChunkReloadKey); } catch { /* Optional recovery state only. */ }
  updateMetadata(routeSnapshot);
  if (pendingSkipFocus) {
    pendingSkipFocus = false;
    focusMainContent(page);
  } else if (focusAfter || privacyHash) {
    focusHashTarget(focusAfter || privacyHash);
  }
}

function updateMetadata(currentRoute: Route): void {
  const meta = pageSeo(currentRoute, config, window.location.search, window.location.origin);
  document.title = meta.title;
  setMeta('description', meta.description);
  setMeta('robots', meta.robots);
  setPropertyMeta('og:title', meta.title);
  setPropertyMeta('og:description', meta.description);
  setPropertyMeta('og:type', 'website');
  setPropertyMeta('og:site_name', config.projectName);
  setPropertyMeta('og:url', meta.canonical);
  setPropertyMeta('og:image', meta.image);
  setPropertyMeta('og:image:alt', meta.imageAlt);
  setMeta('twitter:card', meta.twitterCard);
  // Only replace our own ownership proof. Other identities and search
  // verification metadata may coexist in the same document.
  const managed = `link[rel~="me"][href="${mastodon.href}"],meta[name="fediverse:creator"],meta[property="fediverse:creator"]`;
  document.head.querySelectorAll(managed).forEach(node => node.remove());
  document.head.querySelectorAll('link[rel="site.standard.publication"],link[rel="site.standard.document"]').forEach(node => node.remove());
  for (const entry of [{ rel: 'me', href: meta.verificationUrl }, meta.standardLink]) {
    if (!entry?.href) continue;
    const link = document.createElement('link');
    link.rel = entry.rel;
    link.href = entry.href;
    document.head.append(link);
  }
  document.head.querySelector('link[data-utilibre-atom]')?.remove();
  if (meta.feed) {
    const link = document.createElement('link');
    link.dataset.utilibreAtom = '';
    link.rel = 'alternate';
    link.type = 'application/atom+xml';
    link.title = meta.feed.title;
    link.href = meta.feed.href;
    document.head.append(link);
  }
  if (meta.fediverseCreator) setMeta('fediverse:creator', meta.fediverseCreator);
  if (meta.canonical) setCanonical(meta.canonical);
  else document.querySelector('link[rel="canonical"]')?.remove();
  for (const existing of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) existing.remove();
  for (const [language, href] of Object.entries(meta.alternates)) {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = language;
    link.href = href;
    document.head.append(link);
  }
  document.getElementById('public-structured-data')?.remove();
  if (meta.structuredData) {
    const data = document.createElement('script');
    data.id = 'public-structured-data';
    data.type = 'application/ld+json';
    data.textContent = serializeStructuredData(meta.structuredData);
    document.head.append(data);
  }
}

function setMeta(name: string, content: string): void {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) { meta = document.createElement('meta'); meta.name = name; document.head.append(meta); }
  meta.content = content;
}

function setPropertyMeta(property: string, content: string): void {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[property="${property}"]`);
  if (!meta) { meta = document.createElement('meta'); meta.setAttribute('property', property); document.head.append(meta); }
  meta.content = content;
}

function setCanonical(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.append(link); }
  link.href = href;
}

function savedTheme(): Theme {
  try {
    const value = localStorage.getItem('portal.theme');
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}
function applyTheme(theme: Theme): void { if (theme === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme; }
