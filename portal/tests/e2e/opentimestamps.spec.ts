import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const fixture = (name: string) => readFileSync('tests/fixtures/ots/' + name);
const payload = (name: string, buffer: Buffer) => ({ name, buffer, mimeType: 'application/octet-stream' });
const sha = (data: Buffer) => createHash('sha256').update(data).digest();
const alice = 'https://alice.btc.calendar.opentimestamps.org';
const hosts = [alice, 'https://bob.btc.calendar.opentimestamps.org'];

// Keep the local regtest receipt and wire bytes, substituting only its URI for
// the two mocked calendars. No upstream writes or calls even during failure.
function withURI(bytes: Buffer, origin: string) {
  const offset = bytes.indexOf(Buffer.from('http://127.0.0.1:'));
  if (offset < 2) throw new Error('Missing fixture calendar');
  return Buffer.concat([bytes.subarray(0, offset - 2), Buffer.from([origin.length + 1, origin.length]), Buffer.from(origin)]);
}

async function pair(page: Page, proof: Buffer, original: Buffer) {
  await page.locator('#document_input').setInputFiles(payload('proof.ots', proof));
  await expect(page.locator('#stamped_holder')).toBeEnabled();
  await page.locator('#stamped_input').setInputFiles(payload('sample.txt', original));
}

test('official sample, mismatch, malformed proof and no implicit requests', async ({ page }) => {
  const external: string[] = [];
  await page.route(/^https:/, route => { external.push(route.request().url()); return route.abort(); });
  await page.goto('/ots/en.html?digest=' + 'ee'.repeat(32) + '&ots=https://example.com');
  const status = page.locator('#statuses');
  await pair(page, readFileSync('public/examples/ots/hello.txt.ots'), readFileSync('public/examples/ots/hello.txt'));
  await expect(status).toContainText('Block 358391');
  await page.locator('#stamped_input').setInputFiles(payload('changed.txt', Buffer.from('edited')));
  await expect(status).toContainText('No match');
  await page.locator('#document_input').setInputFiles(payload('invalid.ots', Buffer.from([1, 2, 3])));
  await expect(status).toContainText('Could not read');
  await expect(page.locator('#create')).toBeHidden();
  await expect(page.locator('#update')).toBeHidden();
  await page.goto('/ots/es.html');
  await pair(page, fixture('sample.pending'), fixture('sample.txt'));
  await expect(status).toContainText('Pendiente');
  await expect(page.locator('#update')).toBeHidden();
  expect(external).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('user-supplied header is a separate check', async ({ page }) => {
  await page.goto('/ots/en.html');
  await pair(page, fixture('sample.txt.ots'), fixture('sample.txt'));
  const status = page.locator('#statuses');
  await expect(status).toContainText('header needed');
  const header = fixture('header.bin');
  await page.locator('#header').setInputFiles(payload('test.bin', header));
  await expect(status).toContainText('Supplied header matches');
  header[36] = header[36]! ^ 1;
  await page.locator('#header').setInputFiles(payload('other.hex', Buffer.from(header.toString('hex'))));
  await expect(status).toContainText('header mismatch');
});

test('only explicit creation sends fresh blinded commitments and saves a pending proof', async ({ page }) => {
  const commitments: Buffer[] = [];
  const original = fixture('sample.txt');
  await page.route(/^https:/, route => {
    const req = route.request();
    const url = new URL(req.url());
    expect(hosts).toContain(url.origin);
    expect(url.pathname + url.search).toBe('/digest');
    expect(req.method()).toBe('POST');
    expect(req.headers().referer).toBeUndefined();
    commitments.push(req.postDataBuffer()!);
    return route.fulfill({ body: withURI(fixture('post.response'), url.origin), headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto('/ots/en.html');
  await page.locator('#document_input').setInputFiles(payload('private.txt', original));
  await expect(page.locator('#create')).toBeVisible();
  expect(commitments).toHaveLength(0);
  const event = page.waitForEvent('download', { timeout: 5000 });
  await page.locator('#create').click();
  const file = await event;
  expect(file.suggestedFilename()).toBe('private.txt.ots');
  const receipt = readFileSync(await file.path());
  expect(commitments).toHaveLength(2);
  expect(commitments[0]).toHaveLength(32);
  expect(commitments[0]).toEqual(commitments[1]);
  expect(commitments[0]).not.toEqual(sha(original));
  expect(sha(Buffer.concat([sha(original), receipt.subarray(67, 83)]))).toEqual(commitments[0]);
  await pair(page, receipt, original);
  await expect(page.locator('#statuses')).toContainText('Pending');
});

test('explicit calendar upgrade replays regtest responses and handles outages', async ({ page }) => {
  const requests: string[] = [];
  await page.route(/^https:/, route => {
    requests.push(route.request().url());
    if (requests.length === 1) return route.abort();
    return route.fulfill({ body: fixture('get.response'), headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto('/ots/en.html');
  await pair(page, withURI(fixture('sample.pending'), alice), fixture('sample.txt'));
  await expect(page.locator('#update')).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.locator('#update').click();
  await expect(page.locator('#statuses')).toContainText('No new proof');
  const download = page.waitForEvent('download', { timeout: 5000 });
  await page.locator('#update').click();
  const proof = readFileSync(await (await download).path());
  expect(requests).toEqual(Array(2).fill(alice + '/timestamp/' + fixture('get.request').toString('hex')));
  await pair(page, proof, fixture('sample.txt'));
  await expect(page.locator('#statuses')).toContainText('header needed');
  await page.locator('#header').setInputFiles(payload('test.bin', fixture('header.bin')));
  await expect(page.locator('#statuses')).toContainText('Supplied header matches');
});

test('batch path binds the file, sibling order, root and receipt', async ({ page }) => {
  await page.goto('/ots/en.html');
  const file = fixture('sample.txt');
  const sibling = sha(Buffer.from('second'));
  const root = sha(Buffer.concat([sha(file), sibling]));
  const proof = fixture('sample.pending');
  root.copy(proof, 33);
  await pair(page, proof, file);
  const status = page.locator('#statuses');
  await expect(status).toContainText('No match');
  const manifest = (side: string) => payload(side + '.json', Buffer.from(JSON.stringify({
    schema: 'utilibre-merkle-v1', sha256: sha(file).toString('hex'), root: root.toString('hex'),
    path: [{ side, sha256: sibling.toString('hex') }],
  })));
  await page.locator('#manifest').setInputFiles(manifest('right'));
  await expect(status).toContainText('Batch path matches. Pending');
  await page.locator('#manifest').setInputFiles(manifest('left'));
  await expect(status).toContainText('manifest does not match');
});
