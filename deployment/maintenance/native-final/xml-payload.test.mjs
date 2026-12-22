// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkXmlPayload, recheckDue} from './xml-payload.mjs';

const item = {
  status: 'needs-review', id: 'CVE-2026-137992', package: 'libexpat1', type: 'debian',
  scope: 'runtime-image', installed: '2.11.0-2+utilibre1', artifact: 'sha256:' + 'b'.repeat(64),
  containers: ['utilibre-expanded-penpot-exporter-1']
};
const narrow = 'de9dd8d6cd41851ab575d5bb1e83fd646d2a93d47e2b042415edfde10e4a754e';
const wide = 'feff89e08c20b7552332b0bebbd2e3105f00725da380043902e0dc66db67fc66';
const xml = 'ac980c0afed237e5f14a6749a9e57af772d388d009a93caf633c20db40840947';
const observe = (version, hashes, changes = {}) => (name, pkg, paths) => {
  const identity = {id: 'a'.repeat(64), image: item.artifact, name};
  const files = Object.fromEntries(paths.map((path, i) => [path, hashes[i]]));
  return {version, files, before: identity, after: {...identity, ...changes}};
};

test('Expat evidence requires the exact narrow and wide providers', () => {
  const proof = checkXmlPayload(item, observe(item.installed, [narrow, wide]));
  assert.equal(proof.id, item.id);
  assert.equal(proof.containerId, 'a'.repeat(64));
  assert.equal(proof.basis, 'libexpat PR 1537');
  assert.equal(proof.files['/usr/lib/x86_64-linux-gnu/libexpatw.so.1.14.0'], wide);
  for (const hashes of [[narrow], [wide, wide], [narrow, narrow]]) {
    assert.throws(() => checkXmlPayload(item, observe(item.installed, hashes)));
  }
});

test('Penpot requires both the system and private XML library', () => {
  const row = {...item, id: 'CVE-2026-86138', package: 'libxml2', installed: '2.12.7+dfsg+really2.9.14-2.1+deb13u3+utilibre1'};
  const proof = checkXmlPayload(row, observe(row.installed, [xml, xml]));
  assert.equal(proof.files['/opt/imagick/lib/deps/libxml2.so.2'], xml);
  assert.throws(() => checkXmlPayload(row, observe(row.installed, [xml, narrow])));
  assert.throws(() => checkXmlPayload(row, observe('other', [xml, xml])));
});

test('An unrelated advisory, role or package never invokes the runtime observer', () => {
  for (const change of [{id: 'CVE-2025-66382'}, {id: 'CVE-2026-86138'}, {package: 'libxml2'},
    {containers: ['unknown']}, {containers: [...item.containers, 'unknown']}, {installed: '2.11.0-2'},
    {type: 'ubuntu'}, {scope: 'host-os'}, {status: 'mitigated'}, {artifact: 'latest'}]) {
    assert.equal(checkXmlPayload({...item, ...change}, () => assert.fail()), null);
  }
});

test('A replacement, restart or image mismatch during verification fails closed', () => {
  for (const changes of [{pid: 5}, {id: 'e'.repeat(64)}, {startedAt: 'later'}]) {
    assert.throws(() => checkXmlPayload(item, observe(item.installed, [narrow, wide], changes)));
  }
  assert.throws(() => checkXmlPayload({...item, artifact: 'sha256:' + 'e'.repeat(64)}, observe(item.installed, [narrow, wide])));
});

test('recheck only measures matching unconditional mitigations due within one day', () => {
  const now = Date.parse('2026-12-21T18:00:00Z');
  const decision = {key: 'd'.repeat(64), status: 'mitigated', expiresAt: '2026-12-22T18:00:00Z'};
  const row = Object.freeze({...item, key: decision.key, status: decision.status, decision: Object.freeze(decision)});
  assert.equal(checkXmlPayload(row, () => assert.fail()), null);
  assert.equal(recheckDue(row, observe(item.installed, [narrow, wide]), now).previousExpiry, decision.expiresAt);
  for (const change of [{key: 'other'}, {status: 'not-affected'}, {condition: {}}, {expiresAt: 'invalid'}]) {
    assert.equal(recheckDue({...row, decision: {...decision, ...change}}, () => assert.fail(), now), null);
  }
  for (const time of [now - 1, now + 86400000]) {
    assert.equal(recheckDue(row, () => assert.fail(), time), null);
  }
  assert.throws(() => recheckDue(row, observe(item.installed, [narrow, narrow]), now));
});

test('Bookworm XML requires the follow-up library and the reviewed role', () => {
  const followup = '7c0a6f31294f103824b764b421bfe250d7ee84bc7d843cb1a3ad02d0afa0ee61';
  const original = 'f3603d5303e6703a7604204aa318ff6702cb42aa4d9c8114e9debd1e4192c0e2';
  for (const name of ['utilibre-community-rssbridge-1', 'utilibre-gathio-postgres-1']) {
    const row = {...item, id: 'CVE-2026-86143', package: 'libxml2', containers: [name],
      installed: '2.9.14+dfsg-1.3~deb12u6+utilibre2'};
    const proof = checkXmlPayload(row, observe(row.installed, [followup]));
    assert.equal(proof.files['/usr/lib/x86_64-linux-gnu/libxml2.so.2.9.14'], followup);
    for (const hash of [original, xml]) {
      assert.throws(() => checkXmlPayload(row, observe(row.installed, [hash])));
    }
    for (const change of [{installed: row.installed.replace('utilibre2', 'utilibre1')},
      {id: 'CVE-2026-137073'}, {package: 'libxml2-dev'}, {containers: ['utilibre-kitchenowl-app-1']}]) {
      assert.equal(checkXmlPayload({...row, ...change}, () => assert.fail()), null);
    }
  }
});
