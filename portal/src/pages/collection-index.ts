// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Language } from '../i18n/index.ts';
import summaries from './collection-index.generated.json' with { type: 'json' };

export const scenarioCollections = summaries;
export function collectionPath(id: string, language: Language) {
  const match = summaries.find(item => item.id === id);
  if (!match) throw new Error('Unknown collection');
  return '/' + language + '/' + match.paths[language];
}
