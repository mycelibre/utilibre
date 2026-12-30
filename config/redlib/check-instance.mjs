// Explicit bounded smoke check, not a scheduled crawler. No real user data.
// Usage: node check-instance.mjs http://PRIVATE_CANDIDATE:8080 REPORT.json
import assert from 'node:assert/strict';
import { isUtf8 } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// The pinned reader emits a query-only link. Its query parser takes the last
// duplicate value, while URLSearchParams.get takes the first. Accept neither
// ambiguity nor a different thread. Forward the original encoded query.
function continuation(href) {
  if (!href?.startsWith('?') || href.includes('#')) return false;
  const query = new URLSearchParams(href);
  const cursor = query.get('cursor');
  if (query.size !== 2 || query.get('sort') !== 'new' || !cursor || cursor.length > 8192) return false;
  const bytes = Buffer.from(cursor, 'base64');
  return bytes.toString('base64') === cursor && isUtf8(bytes);
}

const readerErrors = new Map([
  ['Invalid comments cursor', 'invalid-cursor'],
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
]);

// The caller provides the transport and parser so CI never needs a running reader.
export async function checkBrowsing(origin, revision, fetchPage, parseHTML) {
  assert.equal(origin.pathname, '/');
  assert(!origin.username && !origin.password);
  assert(['http:', 'https:'].includes(origin.protocol));
  const report = { checkedAt: new Date().toISOString(), requests: 0, results: {}, limitations: ['Bounded public fixture requests, not uptime or load testing'] };
  let stage = 'settings';
  let httpStatus;
  async function request(step, path, timeout) {
    stage = step;
    httpStatus = undefined;
    assert(path.startsWith('/') && !path.startsWith('//'));
    assert(++report.requests <= 10, 'Request budget exhausted');
    const url = new URL(path, origin);
    assert.equal(url.origin, origin.origin);
    const response = await fetchPage(url, { redirect: 'manual', signal: AbortSignal.timeout(timeout) });
    httpStatus = response.status;
    return response;
  }
  async function get(step, path) {
    const response = await request(step, path, 35000);
    const body = await response.text();
    assert(body.length < 8 * 1024 * 1024);
    const { document } = parseHTML(body);
    if (response.status === 404) {
      const heading = document.querySelector('#error h1')?.textContent.trim();
      if (heading === 'Reddit data request failed (HTTP 403)') report.upstreamStatus = 403;
      if (readerErrors.has(heading)) report.failureReason = readerErrors.get(heading);
      throw Error('Reader returned 404');
    }
    return { response, body, document };
  }
  function comments(page) {
    assert.equal(page.response.status, 200);
    const ids = [...page.document.querySelectorAll('div.comment[id]')].map(e => e.id);
    assert(ids.length > 0, 'No rendered comments');
    assert(!page.body.includes('Failed to parse page JSON data'));
    for (const el of page.document.querySelectorAll('img[src],script[src],link[rel="stylesheet"][href]')) {
      const resource = new URL(el.getAttribute('src') ?? el.getAttribute('href'), origin);
      assert.equal(resource.origin, origin.origin, 'External automatic resource');
    }
    return ids;
  }
  try {
    const settings = await get('settings', '/settings');
    assert.equal(settings.response.status, 200);
    const info = await get('revision', '/info.json');
    assert.equal(info.response.status, 200);
    assert(info.body.includes(revision));
    const redirect = await get('settings-redirect', '/settings/update?redirect=//example.invalid');
    assert([301, 302, 303, 307, 308].includes(redirect.response.status));
    const location = redirect.response.headers.get('location');
    assert(location && new URL(location, origin).origin === origin.origin);
    report.results.settingsAndRevision = true;
    report.results.externalSettingsRedirectRejected = true;
    const thread = '/r/politics/comments/1xapnji/white_house_blocks_transfer_of_patriot_missiles/';
    const first = await get('thread', thread + '?sort=new');
    const firstIds = comments(first);
    stage = 'continuation';
    httpStatus = undefined;
    const next = first.document.querySelector('a.deeper_replies[href*="cursor="]')?.getAttribute('href');
    if (!continuation(next)) {
      report.failureReason = 'invalid-link';
      throw Error('Invalid continuation link');
    }
    const second = await get('continuation', thread + next);
    const secondIds = comments(second);
    const uniqueNext = secondIds.filter(id => !firstIds.includes(id));
    assert(uniqueNext.length > 0, 'Pagination did not advance');
    const focused = await get('focus', thread + firstIds[0] + '/?sort=new');
    assert(comments(focused).includes(firstIds[0]), 'Focused comment missing');
    report.results.originalThread = { firstPage: firstIds.length, nextPage: secondIds.length, newIds: uniqueNext.length, sortPreserved: true, focusedComment: true };
    const listing = await get('listing', '/r/rust/hot');
    assert.equal(listing.response.status, 200);
    // A valid empty discussion is not a broken comment renderer. Choose a fixture
    // whose native listing advertises replies; still require actual rendered comments.
    const other = [...listing.document.querySelectorAll('a.post_comments[href]')]
      .find(e => Number.parseFloat(e.textContent.trim()) > 0 && /^\/r\/rust\/comments\/[a-z0-9]+\//.test(e.getAttribute('href')))
      ?.getAttribute('href');
    assert(other, 'No discussion with advertised comments in fixture listing');
    report.results.listing = { status: listing.response.status, discussionLinks: listing.document.querySelectorAll('a.post_comments[href]').length };
    const otherPage = await get('discussion', other);
    report.results.secondThreadComments = comments(otherPage).length;
    const image = otherPage.document.querySelector('img[src^="/preview/"],img[src^="/img/"],img[src^="/thumb/"]')?.getAttribute('src');
    if (image) {
      const res = await request('media', image, 25000);
      assert.equal(res.status, 200);
      const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      assert(/^image\/[a-z0-9.+-]{1,64}$/.test(type ?? ''));
      const bytes = (await res.arrayBuffer()).byteLength;
      assert(bytes > 0 && bytes < 8 * 1024 * 1024);
      report.results.proxiedImage = { bytes, type };
    } else report.limitations.push('No image fixture in the selected second thread');
    report.passed = true;
  } catch {
    // The local HTTP response alone cannot identify an upstream refusal.
    // URLs, redirects, cursors, page content and exception messages stay out.
    report.passed = false;
    report.failedStep = stage;
    if (Number.isInteger(httpStatus)) report.httpStatus = httpStatus;
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const recipe = JSON.parse(readFileSync(new URL('./recipe.json', import.meta.url)));
  const { parseHTML } = await import('../../portal/node_modules/linkedom/esm/index.js');
  const report = await checkBrowsing(new URL(process.argv[2]), recipe.source.revision, fetch, parseHTML);
  if (!report.passed) process.exitCode = 1;
  writeFileSync(process.argv[3], JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  console.log(JSON.stringify(report));
}
