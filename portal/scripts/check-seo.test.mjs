import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { parseHTML } from 'linkedom';
import { assertIndexingAllowed, assertPageSemantics, crawlerPathBlocked, generalCrawlerRootBlocked } from './check-seo.mjs';
import { publicSeoPaths } from './indexnow-selection.mjs';

const semantics = (head, body = '<h1>A useful task</h1>') =>
  assertPageSemantics(parseHTML(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`).document, 'https://example.test/en/');
const description = '<meta name="description" content="Complete a useful task.">';

test('semantic check accepts informative and deliberately decorative image alternatives', () => {
  assert.deepEqual(semantics(description, '<h1>A useful task</h1><a aria-label="Home"><img src="logo.svg" alt="" aria-hidden="true"></a><img src="example.png" alt="Fictional three-column chart">'),
    { description: 'Complete a useful task.', images: 2 });
});
test('semantic check rejects absent and whitespace-only descriptions', () => {
  assert.throws(() => semantics(''), /exactly one meta description/);
  assert.throws(() => semantics('<meta name="description" content="  ">'), /empty meta description/);
});
test('semantic check catches duplicate descriptions even when casing differs', () => {
  assert.throws(() => semantics(description + '<meta name="Description" content="A second description.">'), /exactly one meta description/);
});
test('semantic check requires the description in the document head', () => {
  assert.throws(() => semantics('', '<h1>Task</h1>' + description), /description must be in the head/);
});
test('semantic check rejects absent, empty and repeated primary headings', () => {
  assert.throws(() => semantics(description, '<h2>A useful task</h2>'), /one initial-HTML H1/);
  assert.throws(() => semantics(description, '<h1> </h1>'), /empty H1/);
  assert.throws(() => semantics(description, '<h1>Task</h1><h1>Another task</h1>'), /one initial-HTML H1/);
});
test('semantic check rejects a missing alt attribute without rejecting empty decorative alt', () => {
  assert.throws(() => semantics(description, '<h1>Task</h1><img src="example.png">'), /image missing alt attribute/);
});

test('named AI restrictions do not become a wildcard ban', () => {
  assert.equal(generalCrawlerRootBlocked('User-agent: *\nAllow: /\nUser-agent: GPTBot\nDisallow: /\nUser-agent: OAI-SearchBot\nDisallow: /\nUser-agent: *\nDisallow: /api/'), false);
});
test('wildcard disallow detects staging protection, including shared groups and comments', () => {
  assert.equal(generalCrawlerRootBlocked('User-agent: bot\nUser-Agent: *\nContent-Signal: search=no\nDisallow: / # staging'), true);
  assert.equal(generalCrawlerRootBlocked('User-agent: *\nDisallow: /*'), true);
});
test('equal root allow wins across repeated wildcard groups', () => {
  assert.equal(generalCrawlerRootBlocked('User-agent: *\nDisallow: /\nUser-agent: *\nAllow: /'), false);
});
test('empty or private-path exclusions are not root bans', () => {
  assert.equal(generalCrawlerRootBlocked('User-agent: *\nDisallow:\nDisallow: /_portal/\nDisallow: /private/'), false);
  assert.equal(generalCrawlerRootBlocked('User-agent: Bingbot\nDisallow: /'), false);
});

test('search crawler checks catch named and deep path blocks that a wildcard root check misses', () => {
  const named = 'User-agent: *\nAllow: /\nUser-agent: Googlebot\nDisallow: /en/guides/';
  assert.equal(generalCrawlerRootBlocked(named), false);
  assert.equal(crawlerPathBlocked(named, '/en/guides/csv-chart', 'Googlebot'), true);
  assert.equal(crawlerPathBlocked(named, '/es/guias/csv-grafica', 'Googlebot'), false);
  assert.equal(crawlerPathBlocked(named, '/en/guides/csv-chart', 'Bingbot'), false);
  assert.equal(crawlerPathBlocked('User-agent: *\nDisallow: /sitemap.xml', '/sitemap.xml', 'Googlebot'), true);
});

test('named groups override wildcard, repeated groups merge, and longest allow wins a tie', () => {
  const robots = 'User-agent: *\nDisallow: /\nUser-agent: GOOGLEBOT\nDisallow: /en/\nUser-agent: Googlebot\nAllow: /en/guides/\nDisallow: /en/guides/';
  assert.equal(crawlerPathBlocked(robots, '/en/guides/csv-chart', 'Googlebot'), false);
  assert.equal(crawlerPathBlocked(robots, '/en/about', 'Googlebot'), true);
  assert.equal(crawlerPathBlocked(robots, '/es/', 'Googlebot'), false);
  assert.equal(crawlerPathBlocked(robots, '/es/', 'Bingbot'), true);
});

test('robots matching respects case, wildcard paths, end anchors, and literal punctuation', () => {
  const robots = 'User-agent: *\nDisallow: /*/guides/*\nAllow: /en/guides$\nDisallow: /en/?q=\nDisallow: /sitemap.xml$';
  assert.equal(crawlerPathBlocked(robots, '/en/guides'), false);
  assert.equal(crawlerPathBlocked(robots, '/en/guides/csv-chart'), true);
  assert.equal(crawlerPathBlocked(robots, '/en/Guides/csv-chart'), false);
  assert.equal(crawlerPathBlocked(robots, '/en/?q=pdf'), true);
  assert.equal(crawlerPathBlocked(robots, '/sitemap.xml'), true);
  assert.equal(crawlerPathBlocked(robots, '/sitemap.xml.extra'), false);
  assert.equal(crawlerPathBlocked(robots, '/sitemapXxml'), false);
  assert.throws(() => crawlerPathBlocked('User-agent: *\nDisallow: /%65n/', '/en/'), /needs review/);
});

test('maintained public and noindex portal pages stay crawlable without unblocking internal resources', () => {
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
  for (const agent of ['Googlebot', 'Bingbot']) {
    for (const path of [...publicSeoPaths, '/sitemap.xml', '/en/status', '/es/estado', '/en/?q=pdf', '/es/?view=accounts']) {
      assert.equal(crawlerPathBlocked(robots, path, agent), false, `${agent}: ${path}`);
    }
    for (const path of ['/api/config', '/_portal/status', '/healthz', '/page-metadata.json', '/server-built/render.mjs']) {
      assert.equal(crawlerPathBlocked(robots, path, agent), true, `${agent}: ${path}`);
    }
  }
});

const indexing = (head = '', header = '') => assertIndexingAllowed(
  parseHTML(`<html><head>${head}</head><body></body></html>`).document,
  { get: () => header }, 'https://example.test/en/');

test('indexing check catches none, uppercase exclusions and restrictive search-bot metadata', () => {
  for (const header of ['NOINDEX, follow', 'none', 'googlebot: NOINDEX, follow', 'bingbot: none', 'max-snippet: 20, noindex', 'unavailable_after: 25 Jun 2010 15:00:00 PST, noindex']) {
    assert.throws(() => indexing('', header), /header prevents indexing/);
  }
  for (const head of ['<meta name="ROBOTS" content="none">', '<meta name="googlebot" content="NOINDEX">', '<meta name="bingbot" content="noindex,follow">']) {
    assert.throws(() => indexing(head), /metadata prevents indexing/);
  }
  assert.doesNotThrow(() => indexing('<meta name="robots" content="index,follow">', 'max-snippet: 20, max-image-preview: large'));
  assert.doesNotThrow(() => indexing('', 'GPTBot: noindex, nofollow, googlebot: index, follow'));
});
