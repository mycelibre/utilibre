// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { existingSignIn } from '../src/catalog/existing-sign-in.ts';

// Providers at 91b353b. Do not regenerate from the inventory under review.
const providers = new Set(`
13ft actual addy anonymousoverflow audiomass autoredact beaverhabits bentopdf biblioreads
binternet blockbench bookbinder bookplate breezewiki bytestash c2pa calino candlr chartdb
chhoto chitchatter cryptpad cyberchef degoog donetick drawdb drawio excalidraw family-chess
fmd fossflow fourget freetar freshrss galene gathio glyphr gothub graphite gravity grid grist
hatsh image-scrubber ittools jscad jupyterlite kitchenowl kittygram knit kokoro-web
liberaforms libremdb librespeed link-cleaner linkding livecodes lrclib mapshaper markmap mezzo
microstudio minipaint miniqr moocup moodist mumble newsletters newton ntfy numbat omnitools
one-file-core opengist openplan3d openreel openresume opentimestamps pairdrop penpot pollaris
privatebin priviblur projects qr-offline radicale rallly rawgraphs razzia reactive-resume
redlib rimgo rssbridge rustpad safetwitch searxng sketchforge spliit structables
super-productivity svgedit texlyre tiddlywiki translite trip unfurl uptime-kuma vert vikunja
vvveb wakapi wallabag wbo whisper-web wikimore wishlist yopass zip-manager
`.trim().split(/\s+/));

export const endsAt = Date.parse('2027-01-21T23:35:34Z');

// Review the actual access path. An invitation can also be for an app's
// own credentials or for a creator whose guests never need a login.
const independent = new Set([
  'addy', 'beaverhabits', 'bookplate', 'calino', 'fmd', 'freshrss', 'galene', 'liberaforms', 'radicale', 'wallabag',
]);
const sharedAccess = new Set([
  'bytestash', 'linkding', 'opengist', 'penpot', 'rallly', 'reactive-resume', 'vikunja', 'wishlist',
]);
// Only these providers predate the pause and still need a service-level
// review of existing work, local access or shared links.
const pendingReview = new Set(['actual', 'candlr', 'grist', 'projects', 'trip']);

interface AdmissionEntry {
  providerId: string;
  operationalStatus?: string;
  accountAccess?: string;
}

export function checkAdmission(entries: readonly AdmissionEntry[], now = Date.now()) {
  if (!Number.isFinite(now)) throw new Error('Invalid admission check time');
  for (const { providerId, operationalStatus, accountAccess } of entries) {
    if (now < endsAt && (!providers.has(providerId) || (providerId === 'microstudio' && operationalStatus !== 'not-deployed'))) {
      throw new Error(`Application admission paused through 2027-01-21 23:35 UTC (${providerId})`);
    }
    if (providers.has(providerId) && existingSignIn.has(providerId)) {
      if (accountAccess !== 'closed-registration') throw new Error(`Keep existing sign-in only (${providerId})`);
      continue;
    }
    if (!accountAccess || independent.has(providerId) || sharedAccess.has(providerId)) continue;
    if (providers.has(providerId) && pendingReview.has(providerId)) continue;
    throw new Error(`Review independent or guest access before admission. New Utilibre-only logins are paused (${providerId})`);
  }
}
