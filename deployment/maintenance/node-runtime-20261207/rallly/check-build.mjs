// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Run in a network-isolated worker from the built workspace root.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const web = createRequire(resolve('apps/web/package.json'));
const read = file => readFileSync(resolve('apps/web', file), 'utf8');

test('the compiled callback preserves the registered public address', () => {
  const {redirects} = JSON.parse(read('.next/routes-manifest.json'));
  const oidc = redirects.filter(rule => rule.source === '/api/auth/callback/oidc');
  assert.equal(oidc.length, 1);
  assert.equal(oidc[0].destination, '/api/better-auth/callback/oidc');
  assert.equal(oidc[0].statusCode, 307);
  assert.ok(read('src/lib/auth.ts').includes('redirectURI: absoluteUrl("/api/auth/callback/oidc")'));
});

test('both OIDC entry points use the installed social provider client', async () => {
  for (const file of [
    'src/app/[locale]/(auth)/login/components/oidc-auto-sign-in.tsx',
    'src/features/auth/components/login-with-oidc.tsx',
  ]) {
    const source = read(file);
    assert.match(source, /authClient\.signIn\.social\(\{\s+provider: "oidc",/);
    assert.ok(source.includes('validateRedirectUrl(redirectTo) || "/"'));
  }
  const {createAuthClient} = await import(pathToFileURL(web.resolve('better-auth/client')));
  const {InferServerPlugin} = await import(pathToFileURL(web.resolve('better-auth/client/plugins')));
  const requests = [];
  const client = createAuthClient({
    baseURL: 'https://poll.example.invalid/api/better-auth',
    plugins: [InferServerPlugin()],
    fetchOptions: {
      customFetchImpl: async (url, options) => {
        requests.push([String(url), options.method, JSON.parse(options.body)]);
        return Response.json({redirect: false});
      },
    },
  });
  const data = {provider: 'oidc', callbackURL: '/', errorCallbackURL: '/login'};
  const result = await client.signIn.social(data);
  assert.equal(result.error, null);
  assert.deepEqual(requests, [['https://poll.example.invalid/api/better-auth/sign-in/social', 'POST', data]]);
});
