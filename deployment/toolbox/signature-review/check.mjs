// Temporary loopback harness for BentoPDF's upstream validation module only.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cert, key, pdf } from './fixtures.mjs';
import fs from 'node:fs';
import { createServer } from 'node:https';
import path from 'node:path';
import { chromium } from 'playwright';
import typescript from 'typescript';

const [fixtures, executablePath] = process.argv.slice(2);
const pdfBytes = pdf(true);
const ts = fs.readFileSync(path.join(fixtures, 'validate-signature-pdf.ts'), 'utf8');
const js = typescript.transpileModule(ts, { compilerOptions: {
  target: typescript.ScriptTarget.ES2022, module: typescript.ModuleKind.ESNext,
} }).outputText;
const imports = '{"imports":{"node-forge":"/export.js"}}';
const mapHash = createHash('sha256').update(imports).digest('base64');
const files = new Map([
  ['/', '<!DOCTYPE html><script src="/forge.js"></script><script type="importmap">' + imports + '</script>'],
  ['/forge.js', fs.readFileSync(path.join(fixtures, 'forge.min.js'))],
  ['/export.js', 'export default window.forge;'],
  ['/i18n/i18n.js', 'export function trText(message) { return message; }'],
  ['/logic/validate.js', js],
]);
const errors = [];
const server = createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
  if (req.method !== 'GET' || !files.has(req.url)) {
    errors.push('Unexpected request');
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': req.url === '/' ? 'text/html' : 'application/javascript',
    'Content-Security-Policy': "default-src 'none'; script-src 'self' 'sha256-" + mapHash + "'; connect-src 'none'",
  });
  res.end(files.get(req.url));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'https://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath, args: ['--disable-dev-shm-usage'] });
  const page = await browser.newPage({ serviceWorkers: 'block', ignoreHTTPSErrors: true });
  await page.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    errors.push('Unexpected external request');
    return route.abort();
  });
  page.on('pageerror', () => errors.push('Browser error'));
  await page.goto(origin);
  const results = await page.evaluate(async ({ unsigned, signed, pem }) => {
    const { validatePdfSignatures } = await import('/logic/validate.js');
    const anchor = window.forge.pki.certificateFromPem(pem);
    const bytes = text => new TextEncoder().encode(text);
    const review = (text, certificate) => validatePdfSignatures(bytes(text), certificate);
    return {
      unsigned: await review(unsigned),
      known: await review(signed, anchor),
      unknown: await review(signed),
      changed: await review(signed.replace('% Review', '% Edited'), anchor),
      later: await review(signed + '% Additional bytes\n', anchor),
    };
  }, { unsigned: pdf(false), signed: pdfBytes, pem: fs.readFileSync(cert, 'utf8') });
  assert.equal(results.unsigned.length, 0);
  for (const [test, expected] of Object.entries({
    known: { isValid: true, isTrusted: true, isExpired: false, cryptoVerified: true, coverageStatus: 'full' },
    unknown: { isValid: true, isTrusted: false, cryptoVerified: true, coverageStatus: 'full' },
    changed: { isValid: false, cryptoVerified: false },
    later: { isValid: false, cryptoVerified: true, coverageStatus: 'partial' },
  })) {
    assert.equal(results[test].length, 1, test);
    for (const [name, value] of Object.entries(expected)) {
      assert.equal(results[test][0][name], value, test + '.' + name);
    }
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ cases: Object.keys(results), browser: browser.version(), activated: false }));
} finally {
  await browser?.close();
  server.close();
}
