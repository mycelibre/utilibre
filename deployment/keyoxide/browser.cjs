// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// test.py owns the private network namespace check and both mock providers.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { networkInterfaces } = require('node:os')
const { isAbsolute } = require('node:path')
const { CHROMIUM, PLAYWRIGHT_CORE } = process.env
assert(process.getuid() !== 0 && Object.keys(networkInterfaces()).join() === 'lo')
assert(isAbsolute(CHROMIUM) && isAbsolute(PLAYWRIGHT_CORE))
const { chromium } = require(PLAYWRIGHT_CORE)
const origin = 'http://127.0.0.1:8080'
const [, , fingerprint, expectedArchive] = process.argv
assert.match(fingerprint, /^[0-9a-f]{40}$/)
assert.match(expectedArchive, /^[0-9a-f]{64}$/)

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(7500)
  const errors = []
  const lookups = []
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin || request.method() !== 'GET') {
      errors.push('Unexpected request outside the local workflow')
      return route.abort()
    }
    if (url.pathname.startsWith('/api/')) lookups.push(url.pathname)
    return route.continue()
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', res => { if (!res.ok()) errors.push(res.status() + ' ' + res.url()) })
  await page.addInitScript(() => {
    window.policyViolations = []
    document.addEventListener('securitypolicyviolation', event => window.policyViolations.push(event.violatedDirective))
  })
  const source = page.locator('a[href="/utilibre-source.tar.gz"]')
  await page.goto(origin)
  assert(await source.isVisible())
  const query = page.locator('#query')
  const submit = page.locator('#search input[type=submit]')
  await query.fill('abc')
  await submit.click()
  assert.equal(await query.evaluate(input => input.validity.patternMismatch), true)
  assert.equal(page.url(), origin + '/')
  assert.deepEqual(await page.evaluate(() => window.policyViolations), [])
  assert.deepEqual(lookups, [])
  await query.clear()
  await query.fill(fingerprint)
  assert.equal(await query.inputValue(), fingerprint)
  await submit.click()
  await page.waitForURL(origin + '/hkp/' + fingerprint)
  assert(await source.isVisible())
  assert.equal(await page.locator('kx-key .title').innerText(), fingerprint)
  assert.match(await page.locator('main').innerText(), /omitimos sin verificarlas/)
  for (const [letter, status, message] of [
    ['a', 'success', 'HAS BEEN verified'],
    ['b', 'failed', 'COULD NOT BE verified']
  ]) {
    const claim = page.locator('kx-claim[data-status=' + status + ']')
    await claim.locator('summary').click()
    assert.equal(JSON.parse(await claim.getAttribute('data-claim')).uri,
      'https://gist.github.com/Example/' + letter.repeat(32))
    assert((await claim.locator('.content').innerText()).includes(message))
  }
  assert.equal(await page.locator('kx-claim').count(), 2)
  assert.deepEqual(lookups, ['/api/3/get/http', '/api/3/get/http'])
  await page.locator('kx-key summary').click()
  await page.getByRole('button', { name: 'Show QR code for cryptographic fingerprint' }).click()
  await page.locator('#dialog--qr[open]').waitFor()
  assert.equal(await page.locator('#qr--altLink').innerText(), 'OPENPGP4FPR:' + fingerprint.toUpperCase())
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  assert.deepEqual(await page.evaluate(() => window.policyViolations), [])
  if (width === 1280) {
    // At the configured 2 MiB/s this takes about half a minute.
    const download = page.waitForEvent('download')
    await source.click()
    const archive = await download
    const hash = createHash('sha256')
    for await (const bytes of await archive.createReadStream()) hash.update(bytes)
    assert.equal(hash.digest('hex'), expectedArchive)
    await archive.delete()
  }
  assert.deepEqual(errors, [])
  await page.context().close()
}

async function main() {
  const browser = await chromium.launch({ executablePath: CHROMIUM })
  try {
    await exercise(browser, 390)
    await exercise(browser, 1280)
    console.log('PASS · Chromium ' + browser.version() + ', narrow and wide, Gist results, skipped claim, QR and source bytes')
  } finally {
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
