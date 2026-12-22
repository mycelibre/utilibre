// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { noticeActive, noticeEnd, noticeText } from '../../../portal/src/components/ntfy-maintenance.ts';

// This runs alongside ntfy's UI, outside its subscription and delivery code.
// Follow SPA navigation and language changes without reading any topic content.
if (noticeActive() && location.hostname === 'notify.utilibre.org') {
  const panel = document.createElement('aside');
  panel.id = 'utilibre-ntfy-maintenance';
  panel.style.cssText = 'box-sizing:border-box;width:calc(100% - 32px);max-width:680px;margin:12px auto;padding:10px 14px;border-inline-start:4px solid #399c87;background:rgba(57,156,135,.13);color:inherit;text-align:start;font:inherit;font-size:14px;line-height:1.45;overflow-wrap:anywhere;flex-shrink:0';
  const heading = document.createElement('strong');
  const when = document.createElement('div');
  const impact = document.createElement('div');
  when.style.cssText = 'font-weight:500;font-variant-numeric:tabular-nums;margin:2px 0 4px';
  panel.append(heading, when, impact);
  const observer = new MutationObserver(refresh);
  const expiry = setTimeout(finish, noticeEnd - Date.now());
  function finish() {
    observer.disconnect();
    clearTimeout(expiry);
    window.removeEventListener('pageshow', refresh);
    panel.remove();
  }
  function refresh() {
    if (!noticeActive()) return finish();
    const toolbar = document.querySelector('#root main > .MuiToolbar-root');
    if (!toolbar || location.pathname !== '/') {
      panel.remove();
      return;
    }
    const language = document.documentElement.lang.startsWith('es') ? 'es' : 'en';
    if (language !== panel.lang) {
      const copy = noticeText(language, true);
      panel.lang = language;
      heading.textContent = copy.title;
      panel.setAttribute('aria-label', copy.title);
      when.textContent = [copy.when, copy.utc].filter(Boolean).join(' · ');
      impact.textContent = copy.impact;
    }
    if (toolbar.nextElementSibling !== panel) toolbar.after(panel);
  }
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  const root = document.getElementById('root');
  if (root) observer.observe(root, { subtree: true, childList: true });
  window.addEventListener('pageshow', refresh);
  refresh();
}
