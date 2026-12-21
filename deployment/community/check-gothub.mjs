// Exercise public content and the Accept-Encoding regression on read-only roots.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { networkInterfaces, tmpdir } from 'node:os';
import { chromium } from '../../portal/node_modules/playwright-core/index.mjs';

const isolated = process.argv[2] === '--loopback';
assert.equal(process.argv.length, isolated ? 3 : 2, 'Expected no options or --loopback');
if (isolated) assert.deepEqual(Object.keys(networkInterfaces()), ['lo']);
const origin = isolated ? 'http://127.0.0.1:8080' : process.env.GOTHUB_CHECK_ORIGIN || 'https://gothub.utilibre.org';
for (const encoding of ['gzip', 'identity']) {
  const response = await fetch(`${origin}/css/global.css?v=24bedc8-p2`, {
    headers: { 'Accept-Encoding': encoding }, signal: AbortSignal.timeout(20000),
  });
  assert.equal(response.status, 200, `${encoding} stylesheet`);
  assert.match(response.headers.get('content-type'), /^text\/css/);
  assert.match(await response.text(), /font-family/);
}
const screenshots = await mkdtemp(tmpdir() + '/utilibre-gothub-check-');
const browser = await chromium.launch({ headless: true, executablePath: isolated ? process.env.CHROMIUM : undefined });
try {
  for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const failedAssets = [];
    if (isolated) {
      page.on('request', request => {
        const url = new URL(request.url());
        if (url.protocol.startsWith('http') && url.origin !== origin) failedAssets.push(url.origin);
      });
    }
    page.on('response', response => {
      if (/\/css\/|\/logo.svg|\/favicon.ico/.test(response.url()) && !response.ok()) failedAssets.push(response.url());
    });
    assert.equal((await page.goto(origin)).status(), 200);
    await page.locator('link[rel=stylesheet]').evaluate(element => {
      if (!element.sheet || !element.sheet.cssRules.length) throw new Error('Stylesheet was not applied');
    });
    await page.screenshot({ path: `${screenshots}/${name}-home.png` });
    if (isolated) {
      assert.equal((await page.goto(`${origin}/about`)).status(), 200);
      assert.match(await page.locator('body').innerText(), /gothub/i);
    } else {
      assert.equal((await page.goto(`${origin}/mycelibre/utilibre`)).status(), 200);
      assert.match(await page.locator('body').innerText(), /utilibre/i);
      await page.screenshot({ path: `${screenshots}/${name}-repository.png` });
    }
    assert.equal(failedAssets.length, 0, failedAssets.join(', '));
    await context.close();
  }
  if (isolated) {
    console.log(JSON.stringify({loopback:true, encodings:['gzip','identity'], widths:[1280,390],
      homepage:true, about:true, repositoryChecked:false, fileChecked:false}));
  } else {
    const file = await fetch(`${origin}/mycelibre/utilibre/blob/main/README.md`, { signal: AbortSignal.timeout(30000) });
    assert.equal(file.status, 200);
    assert.match(await file.text(), /Utilibre/);
    console.log(`GotHub: gzip/identity CSS, styled desktop/mobile pages, repository and file passed. Screenshots: ${screenshots}`);
  }
} finally {
  await browser.close();
}
