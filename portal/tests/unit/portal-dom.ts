import { parseHTML } from 'linkedom';
import { afterEach, vi } from 'vitest';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

// LinkeDOM lacks the viewport and some reflected properties used by the interactive shell.
const restore: Array<() => void> = [];
export function property(target: object, key: string, descriptor: PropertyDescriptor) {
  const old = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, ...descriptor });
  restore.push(() => old ? Object.defineProperty(target, key, old) : Reflect.deleteProperty(target, key));
}

export function portalDom(config: { publicPortalOrigin: string }, path: string) {
  const { document, window: dom } = parseHTML(`<!doctype html><html><head></head><body>
    <a class="skip-link" href="#main-content"></a><div id="app"></div>
    <script id="public-page-config" type="application/json">${JSON.stringify(config)}</script>
  </body></html>`);
  const location = Object.assign(new URL(path, config.publicPortalOrigin), { reload: vi.fn() });
  const update = (_state: unknown, _title: string, url: string) => { location.href = new URL(url, location).href; };
  const history = { pushState: vi.fn(update), replaceState: vi.fn(update) };
  const storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', memoryStorage());
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location }));
  vi.stubGlobal('history', history);
  vi.stubGlobal('navigator', { languages: ['fr', 'es-GT', 'en'], locks: {request: (_key: string, run: () => void) => Promise.resolve(run())} });
  vi.stubGlobal('Element', dom.Element);
  vi.stubGlobal('HTMLAnchorElement', dom.HTMLAnchorElement);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected request')));
  const select = Object.getPrototypeOf(document.createElement('select'));
  property(select, 'value', {
    ...Object.getOwnPropertyDescriptor(select, 'value'),
    set(this: HTMLSelectElement, value: string) {
      for (const option of this.options) option.selected = option.value === value;
    },
  });
  const scroll = vi.fn();
  const focus = vi.fn();
  property(dom.HTMLElement.prototype, 'scrollIntoView', { value: scroll });
  property(dom.HTMLElement.prototype, 'focus', { value: focus });
  const follow = (href: string, className = '') => {
    const link = document.createElement('a');
    // Browser anchors expose the resolved URL even if a fragment cannot be decoded.
    link.setAttribute('href', href);
    Object.defineProperty(link, 'href', { value: new URL(href, location).href });
    link.className = className;
    document.body.append(link);
    const click = new dom.Event('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    link.remove();
    return click.defaultPrevented;
  };
  return { document, location, history, scroll, focus, follow, values: storage.values };
}

afterEach(() => {
  for (const reset of restore.splice(0).reverse()) reset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});
