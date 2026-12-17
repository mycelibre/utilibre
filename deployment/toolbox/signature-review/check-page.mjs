// Exercise the built native BentoPDF pages with local fixtures and an offline browser.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { get as getLocal } from 'node:http';
import { createServer } from 'node:https';
import fs from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { cert, der, expired, key, pdf, unrelated } from './fixtures.mjs';

assert.deepEqual(Object.keys(networkInterfaces()), ['lo']);
const [folder, executablePath] = process.argv.slice(2);
const root = fs.realpathSync(folder);
const flags = process.argv.slice(4);
assert.ok(flags.every(flag => ['--workflows', '--attached'].includes(flag)));
const runWorkflows = flags.includes('--workflows');
const attached = flags.includes('--attached');
const trial = folder === 'trial-site';
assert.ok(!attached || trial, 'Only the unmodified trial policy can be checked against nginx');
assert.ok(trial || folder === 'site');
const checkPolicy = () => assert.deepEqual(JSON.parse(fs.readFileSync(root + '/config.json')),
  { disabledTools: trial ? [] : ['validate-signature-pdf'] });
checkPolicy();
const rules = fs.readFileSync('/inputs/security-offline.conf', 'utf8');
assert.equal(createHash('sha256').update(rules).digest('hex'),
  '86677fbf1da77783315158c67c2c4047a35aba8810965c44203102f5fb220636');
const policy = Object.fromEntries([...rules.matchAll(/^add_header ([\w-]+) "([^"]+)" always;$/gm)]
  .map(([, name, value]) => [name, value]));
assert.ok(policy['Content-Security-Policy'] && policy['Permissions-Policy']);
const mime = {
  '.html':'text/html;charset=utf-8', '.js':'application/javascript', '.css':'text/css',
  '.mjs':'application/javascript', '.wasm':'application/wasm', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2',
};
const errors = [];
if (trial) {
  const nginx = fs.readFileSync('/inputs/nginx.conf', 'utf8');
  assert.equal(createHash('sha256').update(nginx).digest('hex'),
    '392d4e043d8ef31914b4a29fff3d5aec752e43a67b42c38d360048d6a87de247');
  for (const [, name, value] of nginx.matchAll(/^    add_header ([\w-]+) (.+?) always;$/gm)) {
    policy[name] = value.replace(/^"|"$/g, '');
  }
}
let configs = 0;
let delivered = 0;
const server = createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
  const pathname = new URL(req.url, 'https://localhost').pathname;
  const filename = path.resolve(root, '.' + pathname);
  if (!['GET', 'HEAD'].includes(req.method) || !filename.startsWith(root + '/') ||
      !fs.existsSync(filename) || !fs.realpathSync(filename).startsWith(root + '/') ||
      !fs.statSync(filename).isFile()) {
    errors.push('Missing or unexpected local request ' + pathname.slice(0, 100));
    res.writeHead(404).end();
    return;
  }
  if (attached) {
    // nginx serves the same read-only trial tree on loopback. Never fall
    // back to the static fixture when the candidate is missing or differs.
    const fail = () => {
      errors.push('Candidate delivery failed for ' + pathname.slice(0, 100));
      if (!res.headersSent) res.writeHead(502).end();
      else res.destroy();
    };
    const upstream = getLocal({ host:'127.0.0.1', port:8080, path:pathname, method:req.method,
      timeout:16000, agent:false }, response => {
      response.on('error', fail);
      if (response.statusCode !== 200 || Object.entries(policy).some(
        ([name, value]) => response.headers[name.toLowerCase()] !== value)) {
        response.resume();
        return fail();
      }
      const digest = createHash('sha256');
      response.on('data', chunk => digest.update(chunk));
      response.on('end', () => {
        if (req.method === 'GET' && digest.digest('hex') !==
            createHash('sha256').update(fs.readFileSync(filename)).digest('hex')) {
          errors.push('Candidate bytes changed for ' + pathname.slice(0, 100));
        }
        delivered++;
        if (pathname === '/config.json') configs++;
      });
      res.writeHead(200, response.headers);
      response.pipe(res);
    });
    upstream.on('timeout', () => upstream.destroy(Error('Candidate timeout')));
    upstream.on('error', fail);
    return;
  }
  // Match nginx's fixed-length static responses. Only the original site
  // fixture substitutes config.json. The trial reads its real file.
  const config = pathname === '/config.json';
  const fixture = config && !trial ? Buffer.from(JSON.stringify({ disabledTools: [] })) : null;
  if (config) configs++;
  res.writeHead(200, { ...policy, 'Content-Type': mime[path.extname(filename)] || 'application/octet-stream',
    'Content-Length': fixture?.length ?? fs.statSync(filename).size });
  if (req.method === 'HEAD') res.end();
  else if (fixture) res.end(fixture);
  else fs.createReadStream(filename).pipe(res);
});
// Keep idle fixture sockets alive while Chromium runs the PDF and OCR workers.
if (!attached) server.keepAliveTimeout = 90000;
const signed = pdf(true);
const samples = { unsigned: pdf(false), signed, changed: signed.replace('% Review', '% Edited'),
  appended: signed + '% Additional bytes\n', expired: expired(), two: pdf(true, { prior: signed }),
  unsupported: pdf(true, { digest: 'sha3-256' }) };
const pem = fs.readFileSync(cert);
const other = unrelated();
const labels = {
  unsigned: ['No Signatures Found', 'No se encontraron firmas'],
  unknown: ['Self-Signed: Signer Identity Not Verified', 'Autofirmado: no se verificó la identidad del firmante'],
  verified: ['Valid Signature', 'Firma válida'],
  failed: ['Invalid: Cryptographic Verification Failed', 'No válida: falló la verificación criptográfica'],
  appended: ['Modified After Signing (signed part intact)', 'Modificado tras la firma (la parte firmada está intacta)'],
  expired: ['Certificate Expired', 'Certificado vencido'],
  unsupported: ['Unverified: Unsupported Signature Algorithm', 'No verificada: algoritmo de firma no compatible'],
  full: ['Full Coverage', 'Cobertura completa'], partial: ['Partial Coverage', 'Cobertura parcial'],
  unrelated: ['Not in trust chain', 'No está en la cadena de confianza'], trusted: ['Trusted', 'De confianza'],
};

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'https://127.0.0.1:' + server.address().port;
const reports = [];
let browser;
let receipt;
try {
  if (runWorkflows) {
    assert.ok(trial);
    const { workflows } = await import('./check-workflows.mjs');
    receipt = await workflows(root, server.address().port, attached);
    assert.deepEqual(errors, []);
  } else {
    browser = await chromium.launch({ executablePath, args: ['--disable-dev-shm-usage'] });
    for (const [locale, mobile] of [['en', false], ['es', true], ['es', false], ['en', true]]) {
      const index = Number(locale === 'es');
      const context = await browser.newContext({ locale, ignoreHTTPSErrors: true, serviceWorkers: 'block',
        isMobile: mobile, hasTouch: mobile, viewport: mobile ? { width:390, height:844 } : { width:1280, height:854 } });
      let offline = false;
      const cases = [];
      await context.route('**/*', route => {
        const request = route.request();
        if (!offline && request.url().startsWith(origin + '/') && request.method() === 'GET' && !request.postData()) {
          return route.continue();
        }
        errors.push(offline ? 'Request during file handling' : 'External or non-GET request');
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      page.on('pageerror', () => errors.push('Browser error'));
      page.on('websocket', () => errors.push('WebSocket attempted'));
      const response = await page.goto(origin + (index ? '/es' : '') + '/validate-signature-pdf.html',
        { waitUntil: 'networkidle', timeout: 15000 });
      assert.equal(response.status(), 200);
      assert.equal(configs, reports.length + 1, 'Expected one native runtime-policy request per page');
      assert.deepEqual(errors, []);
      assert.equal((await page.locator('html').getAttribute('lang')).split('-')[0], locale);
      if (trial) {
        const text = await page.locator('[data-i18n="tools:validateSignaturePdf.subtitle"]').first().innerText();
        assert.match(text, index ? /revocación ni validez legal/ : /revocation status or legal validity/);
      }
      offline = true;
      await context.setOffline(true);
      const results = page.locator('#results-container');
      const load = async name => {
        if (await page.locator('#file-display-area button').count()) {
          await page.locator('#file-display-area button').click();
          assert.equal(await results.innerText(), '');
        }
        const chooser = page.waitForEvent('filechooser');
        await page.locator('#drop-zone').click();
        await (await chooser).setFiles({ name: 'synthetic-document.pdf', mimeType:'application/pdf',
          buffer: Buffer.from(samples[name]) });
      };
      const anchor = async (buffer, extension = 'pem') => {
        await page.locator('#cert-input').setInputFiles({ name:'synthetic-anchor.' + extension,
          mimeType:'application/octet-stream', buffer });
      };
      async function expect(name, ...keys) {
        const expected = keys.map(k => labels[k][index]);
        try {
          for (const word of expected) await results.getByText(word, { exact:true }).first().waitFor();
          cases.push(name);
        } catch {
          assert.fail(JSON.stringify({ locale, mobile, name, expected, actual: (await results.innerText()).slice(0, 380), errors }));
        }
      }
      await load('unsigned');
      await expect('unsigned', 'unsigned');
      await load('signed');
      await expect('unanchored', 'unknown', 'full');
      await anchor(pem);
      await expect('matching PEM', 'verified', 'full', 'trusted');
      await anchor(other);
      await expect('unrelated anchor', 'unknown', 'unrelated');
      await anchor(der(), 'der');
      await expect('matching DER', 'verified', 'trusted');
      await page.locator('#cert-display-area button').click();
      await expect('anchor removed', 'unknown');
      assert.equal(await results.getByText(labels.trusted[index], { exact:true }).count(), 0);
      await load('changed');
      await expect('changed bytes', 'failed');
      await load('appended');
      await expect('later bytes', 'appended', 'partial');
      await load('expired');
      await expect('expired', 'expired');
      await load('unsupported');
      await expect('unsupported digest', 'unsupported');
      await load('two');
      await anchor(pem);
      await expect('two revisions', 'appended', 'partial', 'verified', 'full');
      assert.deepEqual(await results.locator('h3 + p').allTextContents(), [labels.appended[index], labels.verified[index]]);
      assert.equal(cases.length, 11);
      await context.close();
      assert.deepEqual(errors, []);
      reports.push({ locale, mobile, cases });
    }
    checkPolicy();
    receipt = { reports, configs, browser: browser.version(), activated: false, errors };
  }
  if (attached) {
    assert.ok(delivered > 0 && configs > 0);
    Object.assign(receipt, { delivery:'loopback-nginx', delivered, configs });
  }
  console.log(JSON.stringify(receipt));
} finally {
  await browser?.close();
  server.close();
}
