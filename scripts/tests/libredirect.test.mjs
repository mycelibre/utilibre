// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalog } from '../../portal/src/catalog/catalog.ts';
import { checkInventory, reviewed } from '../../portal/scripts/service-policy.ts';
import { checkDestinations, protectedRoutes, tor } from '../../portal/scripts/libredirect.ts';
import { checkWithdrawal } from '../check-libredirect.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const inventory = JSON.parse(read('deployment/community/delivery-checklist.json'));
const active = inventory.lastVerifiedPublicServices;
const providers = ['biblioreads', 'binternet', 'degoog', 'freetar', 'kittygram', 'privatebin', 'redlib', 'searxng', 'translite'];
const fixture = Object.fromEntries(providers.map(id => {
  const [service, host] = protectedRoutes[id];
  return [service, {clearnet:['https://' + host + '/'], tor:id === 'binternet' ? [tor] : []}];
}));
const response = data => new Response(JSON.stringify(data));
test('LibRedirect protections survive coordinated inventory changes and the end of the pause', () => {
  assert.deepEqual(Object.keys(protectedRoutes).sort(), providers);
  checkDestinations(catalog);
  for (const id of providers) {
    const rows = structuredClone(catalog);
    assert.throws(() => checkDestinations(rows.filter(e => e.id !== id)), /LibRedirect/);
    const row = rows.find(e => e.id === id);
    assert.throws(() => checkDestinations(rows.map(e => e === row ? {...row,configUrlKey:'publicOtherUrl'} : e)), /LibRedirect/);
    const policies = structuredClone(reviewed);
    policies[id][0] = 'withdrawn';
    policies[id][1] = 'unavailable';
    policies[id][4] = 'exempt';
    for (const e of rows.filter(e => e.providerId === id)) e.operationalStatus = 'unavailable';
    assert.throws(() => checkInventory(rows, active.filter(x => x !== id), read('docs/current-operations.md'), undefined, policies), /LibRedirect/);
    assert.throws(() => checkInventory(catalog, active.filter(x => x !== id), read('docs/current-operations.md')), /LibRedirect/);
    assert(!inventory.disabledPortalProbes.includes(id));
  }
  assert.throws(() => checkDestinations(catalog.map(e => ({...e, quickLinks:[]}))), /LibRedirect/);
});

test('both mirrors must pass, absence never withdraws protection, and an alias cannot evade a hold', async () => {
  for (const id of [...providers,'private-router']) {
    await assert.rejects(checkWithdrawal(id, async () => response({})), /protected/);
  }
  let requests = 0;
  await checkWithdrawal('omnitools', async (url, opts) => {
    requests++;
    assert.equal(opts.redirect,'error');
    assert(opts.signal);
    return response(fixture);
  });
  assert.equal(requests,2);
  const added = {reader:{clearnet:['https://NEW.utilibre.org./subpath']}};
  let calls = 0;
  await assert.rejects(checkWithdrawal('omnitools', async () => response(++calls === 1 ? fixture : {...fixture,...added})), /unreviewed/);
  await assert.rejects(checkWithdrawal('unknown', async () => response(fixture)), /Unknown/);
  await checkWithdrawal('omnitools', async () => response({...fixture, unrelated:{clearnet:['https://utilibre.org.example/']}}));
});

test('missing Tor service, truncated feeds, invalid destinations and fetch failures all stop review', async () => {
  const missing = structuredClone(fixture);
  missing.binternet.tor = [];
  for (const data of [{},null,[],missing,{...fixture,redlib:null},{...fixture,reader:{tor:['invalid']}}, {...fixture,reader:{newkind:[]}}]) {
    await assert.rejects(checkWithdrawal('omnitools',async () => response(data)));
  }
  for (const stub of [async () => new Response('',{status:503}),async () => {throw Error('offline');},async () => new Response('{')]) {
    await assert.rejects(checkWithdrawal('omnitools',stub));
  }
});
