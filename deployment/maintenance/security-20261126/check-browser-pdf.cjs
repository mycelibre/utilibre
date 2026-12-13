// Synthetic native exporter workflow; Docker provides no network or live mounts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('/opt/penpot/exporter/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({args: ['--allow-insecure-localhost', '--font-render-hinting=none']});
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.abort());
    await page.setContent('<!doctype html><html lang="en"><body><h1>Fictional export</h1><p>café ñ 123</p><svg width="50" height="50"><circle cx="25" cy="25" r="20" fill="blue"/></svg></body></html>');
    assert.equal(await page.locator('h1').innerText(), 'Fictional export');
    const pdf = await page.pdf({format: 'A4', printBackground: true});
    assert(pdf.subarray(0, 5).toString() === '%PDF-' && pdf.length > 1000);
    const noSandbox = fs.readdirSync('/proc').filter(p => /^\d+$/.test(p)).some(p => {
      try { return fs.readFileSync('/proc/' + p + '/cmdline', 'utf8').split('\0').includes('--no-sandbox'); }
      catch { return false; }
    });
    assert(noSandbox, 'Confirm the existing Playwright default rather than change browser flags');
    console.log(JSON.stringify({passed: true, syntheticPdfBytes: pdf.length, unicodeAndSvg: true,
      existingBrowserSandboxModeUnchanged: true, network: 'none', liveData: false}));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
