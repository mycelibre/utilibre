// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('retired services require an explicit profile and the gateways no longer start them', () => {
  for (const [app, file] of [['breezewiki', '../compose.yaml'], ['rimgo', '../../community/compose.rimgo.yaml']]) {
    const compose = read(file);
    assert.ok(compose.includes(`  ${app}:\n    profiles: [retired-reader]`));
    assert.ok(!compose.includes(`depends_on: [${app}]`));
    assert.ok(compose.includes('../maintenance/retired-reader.conf:/etc/nginx/nginx.conf:ro'));
    assert.ok(compose.includes('/opt/utilibre/toolbox-public:/srv/utilibre-source:ro'));
  }
});

test('retired readers retain the source offer without proxying visitor input', () => {
  const config = read('../../maintenance/retired-reader.conf');
  assert.match(config, /location \/utilibre-source\/\s*\{\s*alias \/srv\/utilibre-source\/;/);
  assert.match(config, /return 410 .*Retiramos este lector.*has been retired/);
  assert.match(config, /access_log off;/);
  assert.match(config, /error_log \/dev\/null;/);
  assert.match(config, /Cache-Control no-store always;/);
  assert.doesNotMatch(config, /proxy_pass|request_uri|\$args|\$http_|return 30[1278]/);
});
