import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../portal/node_modules/playwright/index.mjs';

const editors = {
  microstudio: 'https://microstudio.utilibre.org',
  graphite: 'https://graphite.utilibre.org',
};

async function checkProjects(page) {
  await page.locator('#menu-projects').click();
  await page.locator('#guest-action-guest').waitFor({ state: 'visible' });
}

export async function openEditor(page, editor) {
  const origin = editors[editor];
  for (let attempt = 1; attempt <= 2; attempt++) {
    let interrupted;
    const networkChange = new Promise((_, reject) => {
      interrupted = request => {
        const error = request.failure()?.errorText;
        const url = new URL(request.url());
        if (error === 'net::ERR_NETWORK_CHANGED' && url.origin === origin) {
          reject(new Error(`${error} loading ${url.pathname}`));
        }
      };
    });
    page.on('requestfailed', interrupted);
    try {
      await Promise.race([networkChange, (async () => {
        await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 20_000 });
        if (editor === 'graphite') {
          await page.getByRole('heading', { name: 'Utilibre Vector' }).waitFor({ timeout: 35_000 });
        } else {
          await page.locator('#menu-projects').waitFor();
        }
      })()]);
      return;
    } catch (error) {
      if (attempt === 2 || !error.message.includes('net::ERR_NETWORK_CHANGED')) throw error;
      console.warn(`Retrying ${editor} startup after Chromium reported a network change`);
    } finally {
      page.off('requestfailed', interrupted);
    }
  }
}

async function checkVectorExport(page) {
  await page.getByText('New Document', { exact: true }).click();
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  const viewport = page.locator('[data-viewport]').first();
  await viewport.waitFor();
  const bounds = await viewport.boundingBox();
  assert(bounds?.width > 100 && bounds.height > 100, 'The viewport is too small to draw');
  const x = bounds.x + bounds.width * 0.39;
  const y = bounds.y + bounds.height * 0.38;
  await page.keyboard.press('m');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 125, y + 90, { steps: 12 });
  await page.mouse.up();
  await page.getByText('Rectangle', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByText('Export…', { exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15_000 }),
    page.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  const file = await download.path();
  assert((await stat(file)).size <= 8 * 1024 ** 2, 'Synthetic PNG exceeded its size limit');
  await checkExportedDrawing(page, await readFile(file));
}

export async function checkExportedDrawing(page, bytes) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.subarray(12, 16).toString(), 'IHDR');
  const pixels = bytes.readUInt32BE(16) * bytes.readUInt32BE(20);
  assert(pixels > 0 && pixels <= 16_000_000, 'Synthetic PNG has invalid dimensions');
  const hasDrawing = await page.evaluate(async encoded => {
    const data = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([data], { type: 'image/png' }));
    try {
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      const { data: rgba } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      const pixels = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);
      let drawn = 0;
      // The rectangle is inside the artboard. Its pixels differ from the corner.
      for (const pixel of pixels) {
        if (pixel !== pixels[0]) drawn++;
        if (drawn >= 32) return true;
      }
      return false;
    } finally {
      bitmap.close();
    }
  }, bytes.toString('base64'));
  assert(hasDrawing, 'The exported PNG contains a blank artboard');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const editor = process.argv[2];
  assert(Object.hasOwn(editors, editor), 'Select microstudio or graphite');
  const browser = await chromium.launch({ args: ['--disable-webgpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await openEditor(page, editor);
    if (editor === 'microstudio') await checkProjects(page);
    else await checkVectorExport(page);
    assert.deepEqual(errors, []);
    console.log(`${editor} browser workflow passed.`);
  } finally {
    await browser.close();
  }
}
