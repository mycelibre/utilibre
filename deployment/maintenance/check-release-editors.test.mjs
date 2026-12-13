import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { chromium } from '../../portal/node_modules/playwright/index.mjs';
import { checkExportedDrawing, openEditor } from './check-release-editors.mjs';

test('editor startup retries one browser network change and reports persistent or unrelated failures', async () => {
  for (const [failures, expectedAttempts, expectedError] of [
    [['net::ERR_NETWORK_CHANGED'], 2, null],
    [['net::ERR_NETWORK_CHANGED', 'net::ERR_NETWORK_CHANGED'], 2, /ERR_NETWORK_CHANGED/],
    [['net::ERR_CONNECTION_REFUSED'], 1, /ERR_CONNECTION_REFUSED/],
  ]) {
    const page = new EventEmitter();
    let attempts = 0;
    page.goto = async url => {
      const error = failures[attempts++];
      if (error) {
        page.emit('requestfailed', { url: () => url, failure: () => ({ errorText: error }) });
        throw Error(error);
      }
    };
    page.getByRole = () => ({ waitFor: async () => {} });
    const startup = openEditor(page, 'graphite');
    if (expectedError) await assert.rejects(startup, expectedError);
    else await startup;
    assert.equal(attempts, expectedAttempts);
    assert.equal(page.listenerCount('requestfailed'), 0);
  }
});

test('Chromium decodes the PNG and rejects a blank or truncated export', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const png = async draw => Buffer.from(await page.evaluate(async draw => {
    const canvas = new OffscreenCanvas(48, 48);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 48, 48);
    if (draw) {
      ctx.fillStyle = 'black';
      ctx.fillRect(10, 10, 12, 12);
    }
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, draw));
  const drawing = await png(true);
  await checkExportedDrawing(page, drawing);
  await assert.rejects(checkExportedDrawing(page, await png(false)), /blank artboard/);
  await assert.rejects(checkExportedDrawing(page, drawing.subarray(0, 33)));
});
