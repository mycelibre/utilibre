// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { append, element } from '../utilities/dom.ts';
import type { Language } from '../i18n/index.ts';
import { scenarioCollections, collectionPath } from './collection-index';

/** Small task-led entry point reused on the homepage and guide index. */
export function renderCollectionLinks(language: Language): HTMLElement {
  const es = language === 'es';
  const s = element('section', 'section prose');
  s.append(element('h2','',es ? 'Herramientas para una situación concreta' : 'Tools for an everyday task'));
  s.classList.add('collection-links');
  const list = element('ul', 'collection-links-list');
  for (const collection of scenarioCollections) {
    const li = element('li');
    const a = element('a','',collection.title[language]); a.href = collectionPath(collection.id, language);
    append(li, a, element('p', '', collection.description[language])); list.append(li);
  }
  s.append(list); return s;
}
