import assert from 'node:assert/strict';
import test from 'node:test';
import { probeEditor } from '../maintenance/check-external.mjs';
import { services } from './release-probes.mjs';

const graphite = services.find(service => service.id === 'utilibre-vector');
const magic = Buffer.from('0061736d01000000', 'hex');

function fixture(wasm) {
  return (path, method, host, headers) => {
    if (path === '/') return new Response('<title>Utilibre Vector</title><script src="/assets/index-test.js"></script>', {
      headers: { 'content-type': 'text/html' },
    });
    if (path === '/assets/index-test.js') return new Response('"/assets/graphite_wasm_wrapper_bg-test.wasm"', {
      headers: { 'content-type': 'application/javascript' },
    });
    assert.equal(path, '/assets/graphite_wasm_wrapper_bg-test.wasm');
    assert.equal(method, 'GET');
    assert.deepEqual(headers, { Range: 'bytes=0-7', 'Accept-Encoding': 'identity' });
    return wasm();
  };
}

test('outside probe accepts a ranged binary and a server ignoring Range', async () => {
  for (const status of [200, 206]) {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(magic.subarray(0, 3));
        controller.enqueue(magic.subarray(3));
        controller.close();
      },
    });
    const result = await probeEditor(graphite, fixture(() => new Response(body, {
      status, headers: { 'content-type': 'application/wasm', 'content-range': 'bytes 0-7/2000' },
    })), () => assert.fail('Unexpected retry'));
    assert.equal(result.status, 'passed');
  }
});

test('wrong bytes, short bodies and shifted WASM ranges fail after one retry', async () => {
  for (const [body, range] of [
    [Buffer.alloc(8), 'bytes 0-7/2000'], [magic.subarray(0, 4), 'bytes 0-7/2000'], [magic, 'bytes 8-15/2000'],
  ]) {
    let calls = 0;
    const result = await probeEditor(graphite, fixture(() => {
      calls++;
      return new Response(body, { status: 206, headers: { 'content-type': 'application/wasm', 'content-range': range } });
    }), async () => {});
    assert.equal(calls, 2);
    assert.deepEqual(result, { id: graphite.id, status: 'failed',
      checks: { editor: 'ok', editorBundle: 'ok', wasmBundle: 'unexpected-http-206' } });
  }
});
