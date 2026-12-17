import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {networkInterfaces} from 'node:os';
import {chromium} from '../../portal/node_modules/playwright-core/index.mjs';
const isolated = process.argv[2] === '--loopback';
assert.equal(process.argv.length, isolated ? 3 : 2, 'Expected no options or --loopback');
if (isolated) assert.deepEqual(Object.keys(networkInterfaces()), ['lo']);
const root = isolated ? '/tmp/' : '/opt/utilibre/reports/new-services-20261009/';
const origin = isolated ? 'http://127.0.0.1:8080' : 'https://events.utilibre.org';
const fixture = JSON.parse(await readFile(root + 'gathio-fixture.json', 'utf8'));
const event = origin + '/' + encodeURIComponent(fixture.eventID);
const expectedName = 'Fictional revised deployment event';

// Use the same read-only checks before and after restoring the synthetic data.
// The receipt can be compared without persisting an event ID or edit link.
async function reopen() {
  const get = async path => {
    const r = await fetch(origin + path, {redirect:'error', signal:AbortSignal.timeout(10000)});
    assert.equal(r.status, 200);
    return r;
  };
  const ids = [fixture.eventID, fixture.imported?.eventID];
  assert.notEqual(ids[0], ids[1]);
  for (const id of ids) {
    assert(typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id));
    const html = await (await get('/' + id)).text();
    assert(html.includes(expectedName));
    const ics = await (await get('/export/event/' + id)).text();
    assert(ics.includes('BEGIN:VEVENT') && ics.includes(expectedName));
  }
  const image = await get('/events/' + ids[0] + '.jpg');
  assert.match(image.headers.get('content-type'), /^image\/jpeg/);
  const bytes = await image.arrayBuffer();
  assert(bytes.byteLength > 20);
  return {eventsReopened:2, calendarExports:2, imageSha256:createHash('sha256').update(new Uint8Array(bytes)).digest('hex')};
}

const reopened = isolated ? await reopen() : {};
const browser = await chromium.launch({headless:true, args:['--no-sandbox'],
  executablePath:isolated ? process.env.CHROMIUM : undefined});
const widths = isolated ? [390,1280] : [1280];
try {
  for (const width of widths) {
    const ctx = await browser.newContext({viewport:{width,height:840}});
    const page = await ctx.newPage();
    const origins = new Set(), errors = [];
    const required = r => ['script','stylesheet','font'].includes(r.resourceType());
    page.on('request', r => { if (r.url().startsWith('http')) origins.add(new URL(r.url()).origin); });
    page.on('response', r => {
      if (r.status() === 429 || (required(r.request()) && r.status() >= 400)) {
        errors.push([r.request().resourceType(), r.status()]);
      }
    });
    page.on('requestfailed', r => { if (required(r)) errors.push(r.resourceType()); });
    page.on('pageerror', () => errors.push('JavaScript error'));
    const visit = async url => {
      // Never print the fixture's private edit link in a navigation error.
      const response = await page.goto(url).catch(() => null);
      assert.equal(response?.status(), 200, 'Event page unavailable');
    };
    await visit(origin + '/');
    await page.getByRole('link',{name:/More tools/}).waitFor();
    await visit(event);
    await page.getByText('Fictional revised deployment event',{exact:true}).first().waitFor();
    await visit(event + '?e=' + encodeURIComponent(fixture.editToken));
    assert((await page.locator('body').innerText()).includes('Fictional revised deployment event'));
    await visit(origin + '/data-notes');
    await page.getByText(/Guardá el enlace/).waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    assert.deepEqual([...origins], [origin]);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  const report = {realPublicHttps:!isolated, widths, eventAndEditPage:true, bilingualDataNotes:true,
    portalLink:true, externalBrowserHosts:[], javascriptErrors:[], rateLimitedResponses:0, ...reopened};
  await writeFile(root + 'gathio-browser.json', JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
