// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { PublicConfig } from '../config';
import type { Language } from '../i18n';
import { parseRoute, translatedPath } from '../routes';
import { actionButton, element, setStatus, statusRegion } from '../utilities/dom';

type Publication = { language: Language } & (
  { page: 'guide'; guideId: string } |
  { page: 'task'; taskId: string } |
  { page: 'collection'; collectionId: string }
);

// The server supplies a validated origin. Never fall back to the address bar,
// which may contain a visitor's search, fragment or private collection.
export function appendPageCopy(parent: HTMLElement, config: PublicConfig, route: Publication, interactive: boolean, actions?: HTMLElement) {
  const es = route.language === 'es';
  const collection = route.page === 'collection';
  const copy = actionButton(collection ? (es ? 'Copiar enlace de esta página' : 'Copy this page’s link')
    : (es ? 'Copiar enlace' : 'Copy link'), true);
  copy.dataset.pageCopy = route.page;
  if (!interactive) {
    if (actions) { copy.hidden = true; actions.append(copy); }
    return;
  }
  const origin = config.publicPortalOrigin;
  let url: URL;
  try {
    url = new URL(translatedPath(route, route.language), origin);
    if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password ||
        url.search || url.hash || parseRoute(url.pathname)?.page !== route.page) return;
  } catch { return; }
  if (!actions) {
    actions = element('div', 'guide-actions');
    parent.append(actions);
  }
  actions.append(copy);
  const status = statusRegion('');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const fallback = element('div', 'field');
  fallback.hidden = true;
  const label = element('label', '', collection ? (es ? 'Enlace de la colección' : 'Collection link')
    : (es ? 'Enlace de esta página' : 'Page link'));
  const input = element('input');
  input.id = 'publication-url';
  label.htmlFor = input.id;
  input.type = 'url';
  input.readOnly = true;
  input.value = url.href;
  fallback.append(label, input);
  parent.append(status, fallback);
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      fallback.hidden = true;
      setStatus(status, es ? 'Enlace copiado.' : 'Link copied.', 'success');
    } catch {
      fallback.hidden = false;
      input.focus();
      input.select();
      setStatus(status, es ? 'Copiá manualmente el enlace seleccionado.' : 'Copy the selected link manually.');
    }
  });
}
