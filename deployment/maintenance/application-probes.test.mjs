// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applicationTargets, checkApplications, validEntry } from './check-external.mjs';
import { reviewedServices } from '../../portal/src/catalog/catalog.ts';

test('shared endpoints have distinct application checks and bundled clients have both launch URLs', () => {
  const { targets } = JSON.parse(readFileSync(new URL('../community/external-kuma/targets.json', import.meta.url)));
  const expected = new Map();
  for (const t of targets.filter(row => row.services.length > 1)) {
    for (const id of t.services) {
      const entry = reviewedServices.find(s => s.id === id);
      expected.set(id, new URL(entry.launchPath ?? '', t.url).href);
    }
  }
  for (const lang of ['en', 'es']) {
    expected.set('opentimestamps-' + lang, 'https://utilibre.org/ots/' + lang + '.html');
    expected.set('c2pa-' + lang, 'https://utilibre.org/credentials/?lang=' + lang);
  }
  assert.equal(applicationTargets.length, expected.size);
  assert.deepEqual(new Map(applicationTargets.map(([id,url])=>[id,url])), expected);
  assert.equal(new Set(applicationTargets.map(t=>t[1])).size, expected.size);
});

test('title checks reject wrong-language fallback, challenge, error, redirect and incorrect media type', () => {
  const marker = applicationTargets.find(t=>t[0]==='opentimestamps-es')[2];
  const body = '<title>Verificar un sello de tiempo · OpenTimestamps</title>';
  const html = { 'content-type': 'text/html; charset=utf-8' };
  const page = status => new Response(null, {status, headers:html});
  assert.ok(validEntry(page(200),body,marker));
  for (const status of [302,403,503]) assert.ok(!validEntry(page(status),body,marker));
  assert.ok(!validEntry(new Response(null),body,marker));
  for (const title of ['Verify a timestamp','Just a moment','OmniTools'])
    assert.ok(!validEntry(page(200),'<title>'+title+'</title>Verificar un sello de tiempo',marker));
});

test('the application sweep visits every reviewed URL with bounded parallelism and no redirects', async()=>{
  let pending=0, peak=0;
  const seen=[];
  const results=await checkApplications(async(url,options)=>{
    seen.push(url);
    assert.equal(options.redirect,'manual');
    peak=Math.max(peak,++pending);
    await Promise.resolve();
    pending--;
    const marker=applicationTargets.find(t=>t[1]===url)[2];
    return new Response('<title>'+marker.source+'</title>',{headers:{'content-type':'text/html'}});
  });
  assert.equal(peak,4);
  assert.deepEqual(seen,applicationTargets.map(t=>t[1]));
  assert.deepEqual(results.map(r=>r.id),applicationTargets.map(t=>t[0]));
  assert.ok(results.every(r=>r.status==='passed'));
});
