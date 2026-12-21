// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { compareCondition, ksmbdReviewKeys } from './compare-kernel-review.mjs';

const record = {
  status: 'no-recorded-fix', service: 'Debian kernel', advisory: 'example',
  package: 'linux-image', reportedVersion: '1', queueKey: 'current',
};
function prior(reason, status = 'not-affected') {
  return { scope: 'host-running-kernel', package: record.package, id: record.advisory,
    installed: record.reportedVersion, key: 'previous', status, decision: { status, reason } };
}
const facts = { sameBuildOptions: true, amd64: true, enabled: new Set(), blocked: new Set(['ksmbd']),
  smbPortsUnused: true, coreOutputDisabled: true };
const reason = 'The authenticated cloud build excludes feature with CONFIG_OPT, CONFIG_FOO disabled.';

test('observations are linked to both records and never issue a decision', () => {
  assert.deepEqual(compareCondition(record, prior(reason), facts), {
    advisory: 'example', queueKey: 'current', priorKey: 'previous',
    evidence: 'build-options-unchanged', options: ['CONFIG_OPT', 'CONFIG_FOO'],
  });
  for (const drift of [{ enabled: new Set(['CONFIG_FOO']) }, { sameBuildOptions: false }, { amd64: false }]) {
    assert.equal(compareCondition(record, prior(reason), { ...facts, ...drift }).evidence, 'requires-review');
  }
});

test('only an explicit non-amd64 restriction yields architecture evidence', () => {
  const match = prior('The affected source is confined to arm64.');
  assert.equal(compareCondition(record, match, facts).evidence, 'architecture-unchanged');
  assert.equal(compareCondition(record, match, { ...facts, amd64: false }).evidence, 'requires-review');
  for (const unknown of ['The affected source is confined to amd64.', 'unreviewed', '']) {
    assert.equal(compareCondition(record, prior(unknown), facts).evidence, 'requires-review');
  }
});

test('the SMB observation requires both local controls', () => {
  const advisory = 'CVE-2026-143060';
  const check = changes => compareCondition({ ...record, advisory },
    { ...prior('', 'mitigated'), id: advisory }, { ...facts, ...changes }).evidence;
  assert.equal(check({}), 'module-policy-present');
  assert.equal(check({ smbPortsUnused: false }), 'requires-review');
  assert.equal(check({ blocked: new Set(['nfsd']) }), 'requires-review');
  assert.equal(compareCondition(record, prior('unrelated', 'mitigated'), facts).evidence, 'requires-review');
});

test('a different boot policy or unsupported module requires review', () => {
  const advisory = 'CVE-2021-3864';
  const old = { ...prior('', 'mitigated'), id: advisory };
  assert.equal(compareCondition({ ...record, advisory }, old, facts).evidence, 'core-output-policy-present');
  assert.equal(compareCondition({ ...record, advisory }, old, { ...facts, coreOutputDisabled: false }).evidence, 'requires-review');
  const module = prior('The affected xfs module code is packaged and unloaded.', 'mitigated');
  assert.equal(compareCondition(record, module, facts).evidence, 'requires-review');
  assert.equal(compareCondition(record, module, { ...facts, blocked: new Set(['xfs']) }).module, 'xfs');
});

test('mismatched evidence never transfers between subjects, versions or scopes', () => {
  for (const change of [{ id: 'other' }, { installed: '2' }, { package: 'other' }, { scope: 'image' }, { status: 'fixed' }]) {
    assert.throws(() => compareCondition(record, { ...prior(reason), ...change }, facts));
  }
  for (const change of [{ service: 'other' }, { status: 'fixed' }]) {
    assert.throws(() => compareCondition({ ...record, ...change }, prior(reason), facts));
  }
});

test('ksmbd mitigation depends on the reviewed boot, control and exact advisory', () => {
  const digest = '2'.repeat(64);
  const kernel = { sha256: digest, binding: { package: 'linux-image-example', sourceVersion: '1' } };
  const row = { scope: 'host-running-kernel', artifact: 'host-running-kernel@sha256:' + digest,
    package: kernel.binding.package, installed: '1', id: 'CVE-2026-143060', key: 'key' };
  const controls = { blocked: new Set(['ksmbd']), smbPortsUnused: true };
  const verify = (fields = {}, state = {}) =>
    ksmbdReviewKeys(digest, [{ ...row, ...fields }], kernel, { ...controls, ...state });
  assert.deepEqual(verify(), ['key']);
  for (const drift of [{ id: 'other' }, { artifact: 'previous-boot' }, { installed: '2' },
    { package: 'linux-libc-dev' }, { scope: 'host-os' }, { status: 'not-rechecked' }]) {
    assert.deepEqual(verify(drift), []);
  }
  assert.deepEqual(verify({}, { blocked: new Set() }), []);
  assert.deepEqual(verify({}, { smbPortsUnused: false }), []);
  assert.deepEqual(ksmbdReviewKeys(digest, [row, row], kernel, controls), []);
  assert.deepEqual(ksmbdReviewKeys('3'.repeat(64), [row], kernel, controls), []);
});
