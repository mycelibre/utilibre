// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { CatalogEntry } from '../src/catalog/catalog.ts';

// Sticky minimum from libredirect/instances 26da5bf4. Never regenerate from
// the catalogue being reviewed. A missing feed entry cannot release a hold.
export const protectedRoutes = {
  biblioreads: ['biblioReads', 'biblioreads.utilibre.org', 'publicBooksUrl'],
  binternet: ['binternet', 'binternet.utilibre.org', 'publicBinternetUrl'],
  degoog: ['degoog', 'degoog.utilibre.org', 'publicDegoogUrl'],
  freetar: ['freetar', 'tabs.utilibre.org', 'publicFreetarUrl'],
  kittygram: ['kittygram', 'gram.utilibre.org', 'publicInstagramUrl'],
  privatebin: ['privateBin', 'paste.utilibre.org', 'publicPasteUrl'],
  redlib: ['redlib', 'redlib.utilibre.org', 'publicRedditUrl'],
  searxng: ['searxng', 'search.utilibre.org', 'publicSearchUrl'],
  translite: ['translite', 'translate.utilibre.org', 'publicTranslateUrl'],
} as const;
export const tor = 'http://ued2jl2ahvngdegugysin2fa6malo6omyf33j5tpfgex47erv453wbad.onion/';

export function checkDestinations(entries: readonly CatalogEntry[]) {
  for (const [id, [, , key]] of Object.entries(protectedRoutes)) {
    const entry = entries.find(e => e.id === id);
    if (!entry || entry.providerId !== id || (entry.serviceId ?? id) !== id ||
        !['operational', 'degraded'].includes(entry.operationalStatus) ||
        entry.accountAccess || entry.configUrlKey !== key || (entry.launchPath ?? '/') !== '/' ||
        (id === 'binternet' && !entry.quickLinks?.some(link => link.path === tor))) {
      throw Error('LibRedirect destination must remain available: ' + id);
    }
  }
}
