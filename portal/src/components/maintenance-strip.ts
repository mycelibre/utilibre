// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Language } from '../i18n';
import { element } from '../utilities/dom';
import { noticeActive, noticeEnd, noticeText } from './ntfy-maintenance';

let expiry: number | undefined;

export function addMaintenanceNotice(parent: HTMLElement, language: Language) {
  if (!noticeActive()) return;
  const local = typeof window !== 'undefined';
  const text = noticeText(language, local);
  const strip = element('details', 'ntfy-maintenance');
  strip.setAttribute('data-nosnippet', '');
  const summary = element('summary');
  summary.append(element('strong', '', text.title), element('span', '', text.when), element('span', 'ntfy-disclosure', text.details));
  strip.append(summary, element('p', '', [text.utc, text.impact].filter(Boolean).join(' · ')));
  parent.append(strip);
  if (local && typeof window.setTimeout === 'function' && typeof window.clearTimeout === 'function') {
    window.clearTimeout(expiry);
    expiry = window.setTimeout(() => document.querySelector('.ntfy-maintenance')?.remove(), noticeEnd - Date.now());
  }
}
