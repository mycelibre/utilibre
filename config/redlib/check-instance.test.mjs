// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBrowsing } from './check-instance.mjs';

const origin = new URL('http://reader.example/');
const validNext = '?cursor=YWI%2BY2Q%2FeA%3D%3D&sort=new';
async function run({ failure, next = validNext, heading, refusal = false, media = false, redirect = false } = {}) {
  const calls = [];
  const page = (step, refused = false) => ({ document: {
    querySelector(selector) {
      if (heading && step === 'fictional-private' && selector === '#error h1') return { textContent: heading };
      if (refused && selector === '#error h1') return { textContent: 'Reddit data request failed (HTTP 403)' };
      if (step === '4' && selector.startsWith('a.deeper_replies')) {
        return { getAttribute: () => next };
      }
      if (step === '8' && media && selector.startsWith('img[')) {
        return { getAttribute: () => '/preview/fictional-private' };
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === 'div.comment[id]') return [{ id: step === '5' ? 'next' : 'first' }];
      if (selector === 'a.post_comments[href]') {
        return [{ textContent: '3 replies', getAttribute: () => '/r/rust/comments/abc/post/' }];
      }
      return [];
    },
  } });
  const transport = async (url, options) => {
    calls.push({ origin: url.origin, redirect: options.redirect });
    const step = calls.length;
    if (step === 5 && next === validNext) assert.equal(url.search, validNext);
    if (failure === 'exception' && step === 5) throw Error('fictional-private');
    if (step === failure) return new Response('fictional-private', { status: 404 });
    if (step === 3 || (step === 9 && redirect)) {
      return new Response('', { status: 302, headers: { location: step === 3 ? '/' : 'https://other.example/fictional-private' } });
    }
    return new Response(String(step), { headers: { 'content-type': step === 9 ? 'image/png' : 'text/html' } });
  };
  const report = await checkBrowsing(origin, '2', transport, html => page(html, refusal && html === 'fictional-private'));
  assert.equal(report.requests, calls.length);
  assert(calls.every(call => call.origin === origin.origin && call.redirect === 'manual'));
  assert(!JSON.stringify(report).includes('fictional-private'));
  assert(!JSON.stringify(report).includes('YWI'));
  return report;
}

test('Redlib proves both threads with eight requests and a ninth only for local media', async () => {
  for (const media of [false, true]) {
    const report = await run({ media });
    assert.equal(report.passed, true);
    assert.equal(report.requests, media ? 9 : 8);
    assert.equal(report.results.originalThread.newIds, 1);
    assert.equal(report.failedStep, undefined);
  }
});
test('Redlib distinguishes a failed continuation from a confirmed upstream refusal', async () => {
  for (const refusal of [false, true]) {
    const report = await run({ failure: 5, refusal });
    assert.equal(report.passed, false);
    assert.equal(report.failedStep, 'continuation');
    assert.equal(report.requests, 5);
    assert.equal(report.httpStatus, 404);
    assert.equal(report.upstreamStatus, refusal ? 403 : undefined);
  }
});
test('Redlib discards exception text, previous response codes and media redirects', async () => {
  const error = await run({ failure: 'exception' });
  assert.equal(error.failedStep, 'continuation');
  assert.equal(error.httpStatus, undefined);
  const response = await run({ media: true, redirect: true });
  assert.equal(response.passed, false);
  assert.equal(response.failedStep, 'media');
  assert.equal(response.httpStatus, 302);
  assert.equal(response.requests, 9);
});
test('Redlib rejects ambiguous or displaced continuations before making a fifth request', async () => {
  for (const next of [null, '/other/' + validNext, validNext + '&cursor=YQ%3D%3D',
    validNext + '&sort=old', validNext + '&context=3', validNext + '#fragment',
    '?sort=new', '?cursor=&sort=new', '?cursor=a+b=&sort=new', '?cursor=%2Fw%3D%3D&sort=new',
    '?cursor=' + 'A'.repeat(8196) + '&sort=new']) {
    const report = await run({ next });
    assert.equal(report.passed, false);
    assert.equal(report.failedStep, 'continuation');
    assert.equal(report.failureReason, 'invalid-link');
    assert.equal(report.requests, 4);
    assert.equal(report.httpStatus, undefined);
  }
});
test('Redlib reports only recognized reader errors from the continuation response', async () => {
  for (const [heading, expected] of [['Invalid comments cursor', 'invalid-cursor'],
    ['Reddit did not return a comment tree', 'missing-tree'],
    ['Reddit did not return the requested post', 'missing-post'],
    ['Reddit returned an oversized comment tree', 'oversized-tree'],
    ['Reddit data connection failed', 'connection-failed'],
    ['Reddit data request timed out', 'timeout'],
    ['Reddit data response was interrupted', 'interrupted'],
    ['Reddit data response exceeded 8 MiB', 'oversized-response'],
    ['Reddit returned invalid data', 'invalid-response'],
    ['Reddit returned incomplete data', 'incomplete-response'],
    ['Reddit data request failed (HTTP 429)', 'upstream-rate-limit'],
    ['Reddit data request failed (HTTP 403) fictional-private', undefined]]) {
    const report = await run({ failure: 5, heading });
    assert.equal(report.passed, false);
    assert.equal(report.httpStatus, 404);
    assert.equal(report.failureReason, expected);
    assert.equal(report.upstreamStatus, undefined);
  }
});
