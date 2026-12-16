import { Buffer, File, resolveObjectURL } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterEach, expect, it, vi } from 'vitest';

const fixture = name => readFileSync('tests/fixtures/ots/' + name);
const example = name => readFileSync('public/examples/ots/' + name);
const sha = data => createHash('sha256').update(data).digest();
const alice = 'https://alice.btc.calendar.opentimestamps.org';

// The production build appends the integration module to the upstream client.
// Load the same browser code without Node module resolution. Vitest imports
// the suffix separately so coverage belongs to the maintained source file.
const upstream = name => readFileSync('public/vendor/ots/' + name, 'utf8');
const client = upstream('index.js');
const glue = readFileSync('ots-assets/integration.js', 'utf8');

async function browser(language = 'en') {
  const { document } = parseHTML(readFileSync('public/ots/' + language + '.html', 'utf8'));
  const get = id => document.getElementById(id);
  get('manifest').files = [];
  get('header').files = [];
  const request = vi.fn().mockRejectedValue(new Error('No external network in unit tests'));
  // Only the input events and display operations needed by the integration.
  const $ = selector => {
    const nodes = [...document.querySelectorAll(selector)];
    return {
      on: (type, handler) => nodes.forEach(node => node.addEventListener(type, handler)),
      click(handler) { this.on('click', handler); },
      change(handler) { this.on('change', handler); },
      prop: (name, value) => nodes.forEach(node => { node[name] = value; }),
      hide() { nodes.forEach(node => { node.hidden = true; }); return this; },
      find: sub => $(sub),
      text: text => nodes.forEach(node => { node.textContent = text; }),
    };
  };
  // The upstream decoder checks Array identity. Run both layers in one
  // realm and supply browser globals without exposing a network transport.
  const env = { $, document };
  const names = ['window', 'self', 'global', 'document', '$', 'contact', 'afterRead'];
  const args = [env, env, env, document, $, vi.fn(), vi.fn()];
  expect(client.endsWith(glue)).toBe(true);
  for (const file of ['opentimestamps.min.js', 'crypto-js.js']) {
    compileFunction(upstream(file), names, { filename: file }).call(env, ...args);
  }
  const bindings = 'return { Proof, Document, Hashes, string2Bin, bytesToHex, hexToBytes };';
  Object.assign(env, compileFunction(client.slice(0, -glue.length) + bindings, [...names, 'CryptoJS'])(...args, env.CryptoJS));
  for (const key of ['$', 'document', 'OpenTimestamps', 'Proof', 'Document', 'Hashes', 'string2Bin', 'bytesToHex', 'hexToBytes']) {
    vi.stubGlobal(key, env[key]);
  }
  const stamp = vi.fn();
  vi.stubGlobal('stamp', stamp);
  vi.stubGlobal('fetch', request);
  const hooks = await import('../../ots-assets/integration.js');
  const status = () => get('statuses').textContent;
  const finish = async () => vi.waitFor(() => expect(get('document_input').disabled).toBe(false));
  const select = (name, bytes) => {
    const input = get(name);
    input.files = bytes ? [new File([bytes], name)] : [];
    input.dispatchEvent(new document.defaultView.Event('change'));
  };
  const proof = bytes => {
    const file = new File([bytes], 'file.ots');
    expect(hooks.startRead(file, true)).toBe(true);
    env.Proof.setFile(file);
    env.Proof.data = bytes.toString('latin1');
    hooks.validateReceipt();
    hooks.afterRead();
  };
  const original = async (data, first = false) => {
    const file = new File([data], 'local.txt');
    expect(hooks.startRead(file, first)).toBe(true);
    env.Document.setFile(file);
    env.Hashes.SHA256 = sha(data).toString('hex');
    hooks.afterRead();
    await finish();
  };
  return { get, hooks, status, finish, select, proof, original, request, stamp, ots: env.OpenTimestamps };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('checks the bundled reference block, a changed original and a malformed receipt locally', async () => {
  const b = await browser();
  b.proof(example('hello.txt.ots'));
  expect(b.status()).toBe('Now choose the original file.');
  await b.original(example('hello.txt'));
  expect(b.status()).toContain('Block 358391');
  await b.original('changed');
  expect(b.status()).toContain('No match');
  expect(() => b.proof(Buffer.from('invalid'))).toThrow();
  b.hooks.readError();
  expect(b.get('extras').hidden).toBe(true);
  expect(b.get('statuses').classList.contains('error')).toBe(true);
  expect(b.get('create').hidden).toBe(true);
  expect(b.request).not.toHaveBeenCalled();
});

it('distinguishes missing, supplied, changed and invalid block headers', async () => {
  const b = await browser();
  b.proof(fixture('sample.txt.ots'));
  await b.original(fixture('sample.txt'));
  expect(b.status()).toContain('header needed');
  const header = fixture('header.bin');
  for (const bytes of [header, header.toString('hex')]) {
    b.select('header', bytes);
    await b.finish();
    expect(b.status()).toContain('Supplied header matches');
  }
  header[36] ^= 1;
  b.select('header', header);
  await b.finish();
  expect(b.status()).toContain('header mismatch');
  for (const invalid of ['abc', Buffer.alloc(257)]) {
    b.select('header', invalid);
    await b.finish();
    expect(b.status()).toContain('Invalid header');
  }
  expect(b.request).not.toHaveBeenCalled();
});

it('binds the signed batch to the original, both siblings and their order', async () => {
  const b = await browser('es');
  const data = fixture('sample.txt');
  const hash = sha(data);
  const left = sha('left');
  const right = sha('right');
  const root = sha(Buffer.concat([sha(Buffer.concat([left, hash])), right]));
  const receipt = fixture('sample.pending');
  root.copy(receipt, 33);
  const manifest = {
    schema: 'utilibre-merkle-v1', sha256: hash.toString('hex'), root: root.toString('hex'),
    path: [{ side: 'left', sha256: left.toString('hex') }, { side: 'right', sha256: right.toString('hex') }],
  };
  b.proof(receipt);
  await b.original(data);
  expect(b.status()).toContain('No coincide');
  b.select('manifest', JSON.stringify(manifest));
  await b.finish();
  expect(b.status()).toContain('La ruta del lote coincide. Pendiente');
  for (const invalid of [JSON.stringify({ ...manifest, path: manifest.path.toReversed() }),
    JSON.stringify({ ...manifest, sha256: left.toString('hex') }), '[]', Buffer.alloc(16385)]) {
    b.select('manifest', invalid);
    await b.finish();
    expect(b.status()).toContain('El manifiesto no coincide');
  }
  expect(b.request).not.toHaveBeenCalled();
});

it('requires an explicit action to create a proof and limits the calendar request and reply', async () => {
  const b = await browser();
  const data = fixture('sample.txt');
  expect(b.hooks.startRead({ name: 'empty.ots', size: 0 }, true)).toBe(false);
  expect(b.hooks.startRead({ name: 'large.txt', size: 64 * 1024 * 1024 + 1 }, true)).toBe(false);
  expect(b.hooks.startRead({ name: 'large.ots', size: 32769 }, true)).toBe(false);
  b.hooks.hashing('50%');
  expect(b.status()).toContain('50%');
  await b.original(data, true);
  expect(b.get('create').hidden).toBe(false);
  expect(b.stamp).not.toHaveBeenCalled();
  b.get('create').click();
  expect(b.stamp).toHaveBeenCalledWith('local.txt', sha(data).toString('hex'), 'SHA256');
  const Remote = b.ots.Calendar.RemoteCalendar;
  const calendar = new Remote(alice);
  const commitment = globalThis.hexToBytes(sha('recorded test commitment').toString('hex'));
  await expect(new Remote('https://other.example').submit(commitment)).rejects.toThrow();
  await expect(calendar.submit(commitment.slice(1))).rejects.toThrow();
  expect(b.request).not.toHaveBeenCalled();
  b.request.mockResolvedValueOnce(new globalThis.Response(fixture('post.response')));
  const submitted = await calendar.submit(commitment);
  expect(submitted.allAttestations().size).toBe(1);
  expect(b.request).toHaveBeenCalledWith(alice + '/digest', expect.objectContaining({
    method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    redirect: 'error', body: new Uint8Array(commitment),
  }));
  for (const response of [new globalThis.Response('', { status: 503 }),
    new globalThis.Response(Buffer.alloc(10001)),
    new globalThis.Response(Buffer.concat([fixture('post.response'), Buffer.of(0)]))]) {
    b.request.mockResolvedValueOnce(response);
    await expect(calendar.submit(commitment)).rejects.toThrow();
  }
});

it('upgrades a pending proof only on request, retries a failure and clears the old download', async () => {
  const b = await browser();
  const bytes = fixture('sample.pending');
  const offset = bytes.indexOf(Buffer.from('http://127.0.0.1:'));
  expect(offset).toBeGreaterThan(2);
  // Change only the regtest calendar URI. Retain the original salted commitment.
  b.proof(Buffer.concat([bytes.subarray(0, offset - 2), Buffer.of(alice.length + 1, alice.length), Buffer.from(alice)]));
  await b.original(fixture('sample.txt'));
  expect(b.status()).toContain('Pending');
  expect(b.get('update').hidden).toBe(false);
  expect(b.request).not.toHaveBeenCalled();
  await b.get('update').onclick();
  expect(b.status()).toContain('No new proof');
  expect(b.get('download').hidden).toBe(true);
  b.request.mockResolvedValueOnce(new globalThis.Response(fixture('get.response')));
  await b.get('update').onclick();
  expect(b.status()).toContain('Save the updated proof');
  const link = b.get('download');
  expect(link.download).toBe('file.ots');
  const href = link.href;
  const updated = Buffer.from(await resolveObjectURL(href).arrayBuffer());
  expect(updated.length).toBeGreaterThan(bytes.length);
  expect(b.request.mock.calls.map(([url]) => url)).toEqual(Array(2).fill(alice + '/timestamp/' + fixture('get.request').toString('hex')));
  b.proof(updated);
  expect(resolveObjectURL(href)).toBeUndefined();
  await b.original(fixture('sample.txt'));
  expect(b.status()).toContain('header needed');
  expect(b.request).toHaveBeenCalledTimes(2);
});
