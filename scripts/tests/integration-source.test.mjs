import test from 'node:test';
import assert from 'node:assert/strict';
import { integrationFiles } from '../publish-integration-source.mjs';

const required = ['LICENSE', 'REUSE.toml', 'LICENSES/AGPL-3.0-or-later.txt', 'package.json'];
const tree = names => names.map(name => '100644\t' + name + '\0').join('');

test('integration source retains license references and the root build manifest', () => {
  const shipped = [...required, 'LICENSES/LicenseRef-ASF-License-Text.txt', 'portal/public/favicon.svg', '.env.example'];
  assert.deepEqual(integrationFiles(tree([...shipped, '.env', 'data/cache.json'])), shipped);
  for (const file of required) {
    assert.throws(() => integrationFiles(tree(shipped.filter(name => name !== file))), /Missing integration/);
  }
});

test('reject unsafe archive inputs at the committed revision', () => {
  for (const entry of ['120000\tLICENSES/link', '160000\tportal/module', '100644\tportal/.env',
    '100644\tdeployment/system.env', '100644\tdeployment/addy/relay.env.local',
    '100644\tconfig/signing.pem', '100644\tconfig/host.key',
    '100644\tdeployment/private/settings', '100644\tscripts/backups/file']) {
    assert.throws(() => integrationFiles(tree(required) + entry + '\0'), /Unsafe source/);
  }
});

test('preserve the three public relay profiles and sample settings', () => {
  const files = [...required, 'deployment/addy/relay.env', 'deployment/community/turn/auction.env',
    'deployment/simplelogin/relay.env', 'deployment/evaluation/projects/oidc.env.example'];
  assert.deepEqual(integrationFiles(tree(files)), files);
});
