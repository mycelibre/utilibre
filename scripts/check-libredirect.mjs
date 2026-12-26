// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Manual operator preflight only. Never fetch any of the listed destinations.
import { catalog } from '../portal/src/catalog/catalog.ts';
import { checkDestinations, protectedRoutes, tor } from '../portal/scripts/libredirect.ts';

const feeds = [
  'https://raw.githubusercontent.com/libredirect/instances/main/data.json',
  'https://codeberg.org/LibRedirect/instances/raw/branch/main/data.json',
];
const known = new Set(Object.values(protectedRoutes).map(([name, host]) => name + ' clearnet https://' + host + '/'));
known.add('binternet tor ' + tor);
const isMap = v => v && typeof v === 'object' && !Array.isArray(v);

function verify(data) {
  if (!isMap(data)) throw Error('Invalid feed');
  const pending = new Set(known);
  for (const [frontend, networks] of Object.entries(data)) {
    if (!isMap(networks) || !Object.keys(networks).length) throw Error('Invalid frontend');
    for (const [network, addresses] of Object.entries(networks)) {
      if (!['clearnet','tor','i2p','loki'].includes(network) || !Array.isArray(addresses)) throw Error('Invalid network');
      for (const address of addresses) {
        const url = typeof address === 'string' && URL.parse(address);
        if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw Error('Invalid URL');
        const host = url.hostname.replace(/\.$/, '');
        if (host === 'utilibre.org' || host.endsWith('.utilibre.org') || host === new URL(tor).hostname) {
          const key = [frontend, network, url.href].join(' ');
          if (!known.has(key)) throw Error('Hold all withdrawals for an unreviewed LibRedirect destination');
          pending.delete(key);
        }
      }
    }
  }
  if (pending.size) throw Error('Incomplete LibRedirect coverage. Keep all holds.');
}

export async function checkWithdrawal(id, request = fetch) {
  checkDestinations(catalog);
  const entry = catalog.find(e => e.id === id);
  if (!entry) throw Error('Unknown catalog entry');
  if (Object.hasOwn(protectedRoutes, entry.providerId)) throw Error('LibRedirect destination protected from retirement');
  for (const feed of feeds) {
    const response = await request(feed, { redirect:'error', credentials:'omit', signal:AbortSignal.timeout(10000) });
    if (!response.ok) throw Error('Feed unavailable');
    verify(await response.json());
  }
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 3) throw Error('Supply one catalog ID');
    await checkWithdrawal(process.argv[2]);
    console.log('Both LibRedirect feeds checked. Other withdrawal gates still apply.');
  } catch (error) {
    console.error('Stop withdrawal.', error instanceof TypeError ? 'Feed check failed.' : error.message);
    process.exitCode = 1;
  }
}
