// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectSnapshot } from './backup-native.mjs';
import { evidence, receipt, sha } from './completion.mjs';
import { classes, day, reviewLocal } from './local-retention.mjs';

const now = Date.parse('2027-01-03T17:00:00Z');
const accounts = ['rallly.dump', 'pollaris.dump', 'pollaris-private.tar.gz', 'private-config.tar.gz'];
const complete = {
  community: [...accounts, 'kuma.sqlite', 'fmd.sqlite', 'mumble.sqlite', 'additional-private-config.tar.gz'],
  vikunja: ['native-dump.zip', 'config-private.tar.gz'],
};
async function setup(t, id) {
  const root = await mkdtemp(join(tmpdir(), 'membership-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const spec = {...classes.find(c => c.id === id), root};
  async function add(age, members, empty) {
    const date = new Date(now - age * day - 5000);
    const name = id === 'community' ? date.toISOString().replace(/[:.]/g, '-') :
      'vikunja-' + date.toISOString().replace(/[-:]/g, '').replace('.000', '');
    const dir = join(root, name);
    await mkdir(dir);
    let text = '';
    for (const f of members) {
      const body = f === empty ? '' : 'fixture ' + f;
      await writeFile(join(dir, f), body);
      text += sha(body) + '  ' + f + '\n';
    }
    await writeFile(join(dir, spec.marker), text);
    if (id === 'community') {
      const proof = evidence(id, dir, sha(text), date.toISOString());
      await writeFile(join(dir, receipt), JSON.stringify(proof), {mode:0o600});
    }
    for (const f of [...members, spec.marker, ...(id === 'community' ? [receipt] : []), '']) {
      await utimes(join(dir, f), date, date);
    }
    return dir;
  }
  await add(16, complete[id]);
  await add(1, complete[id]);
  return {spec, add};
}

for (const [id, members] of Object.entries(complete)) {
  test(id + ' accepts complete replacements in both selectors', async t => {
    const {spec, add} = await setup(t, id);
    const latest = await add(0, members);
    assert.equal((await inspectSnapshot(spec, now)).directory, latest);
    const plan = await reviewLocal(spec, now);
    assert.equal(plan.keep, 2);
    assert.equal(plan.held.length, 0);
    assert.equal(plan.remove.length, 1);
  });
  const primary = id === 'community' ? 'kuma.sqlite' : 'native-dump.zip';
  for (const [reason, files, empty] of [
    ...members.map(f => ['missing ' + f, members.filter(n => n !== f)]),
    ['zero-byte payload', members, primary],
    ['unexpected payload', [...members, 'unknown.txt']],
  ]) {
    test(id + ' rejects ' + reason + ' even with matching checksums', async t => {
      const {spec, add} = await setup(t, id);
      await add(0, files, empty);
      await assert.rejects(inspectSnapshot(spec, now), /membership|payload/);
      const review = await reviewLocal(spec, now);
      assert.equal(review.held.length, 1);
      assert.equal(review.keep, 1);
      assert.equal(review.blocked, 'insufficient-fresh-copies');
      assert.equal(review.remove, undefined);
    });
  }
}
