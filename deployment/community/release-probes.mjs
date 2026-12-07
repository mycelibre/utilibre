const maxBody = 1024 * 1024;

export const services = [
  { id: 'microstudio', host: 'microstudio.utilibre.org' },
  { id: 'utilibre-vector', host: 'graphite.utilibre.org' },
];

async function probe(request, path, check, method = 'GET', headers) {
  try {
    const response = await request(path, method, undefined, headers);
    try {
      return await check(response) ? 'ok' : `unexpected-http-${response.status}`;
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  } catch {
    return 'request-failed';
  }
}

async function limitedText(response) {
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks).toString('utf8');
      length += value.length;
      if (length > maxBody) throw Error('Probe response exceeded its limit');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
}

const mediaType = (response, pattern) =>
  response.status === 200 && pattern.test(response.headers.get('content-type') ?? '');
const html = response => mediaType(response, /^text\/html\b/i);
const javascript = response => mediaType(response, /^(?:application|text)\/(?:java|ecma)script\b/i);

export function publicRequestFor(service) {
  return (path, method, host = service.host, headers) => fetch(new URL(path, `https://${host}`), {
    method, headers, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(6000),
  });
}

// Some edge caches ignore Range. In either case read only the WASM v1 header.
async function wasmHeader(response) {
  if (![200, 206].includes(response.status) ||
      !/^application\/wasm\b/i.test(response.headers.get('content-type') ?? '')) return false;
  if (response.status === 206 && !/^bytes 0-7\/\d+$/.test(response.headers.get('content-range') ?? '')) return false;
  const expected = Buffer.from('0061736d01000000', 'hex');
  const reader = response.body.getReader();
  let offset = 0;
  try {
    while (offset < expected.length) {
      const { value, done } = await reader.read();
      if (done) return false;
      const count = Math.min(value.length, expected.length - offset);
      if (!expected.subarray(offset, offset + count).equals(value.subarray(0, count))) return false;
      offset += count;
    }
    return true;
  } finally {
    await reader.cancel();
  }
}

export async function checkService(service, request) {
  if (service.id === 'microstudio') {
    const runtime = (path, method) => request(path, method, 'microstudio-run.utilibre.org');
    const [editor, editorBundle, preview, previewBundle] = await Promise.all([
      probe(request, '/', async response => html(response) && /id="menu-projects"/.test(await limitedText(response))),
      probe(request, '/all.js', javascript, 'HEAD'),
      probe(runtime, '/', response => response.status === 302 &&
        response.headers.get('location') === 'https://microstudio.utilibre.org/' &&
        /^sandbox\b/.test(response.headers.get('content-security-policy') ?? ''), 'HEAD'),
      probe(runtime, '/all.js', javascript, 'HEAD'),
    ]);
    return { editor, editorBundle, preview, previewBundle };
  }

  let script;
  const editor = await probe(request, '/', async response => {
    if (!html(response)) return false;
    const body = await limitedText(response);
    script = body.match(/<script\b[^>]+src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
    return body.includes('<title>Utilibre Vector</title>') && Boolean(script);
  });
  let wasm;
  const editorBundle = editor !== 'ok' ? 'skipped' : await probe(request, script, async response => {
    if (!javascript(response)) return false;
    wasm = (await limitedText(response)).match(/\/assets\/graphite_wasm_wrapper_bg-[\w-]+\.wasm/)?.[0];
    return Boolean(wasm);
  });
  const wasmBundle = editorBundle !== 'ok' ? 'skipped' :
    await probe(request, wasm, wasmHeader, 'GET', { Range: 'bytes=0-7', 'Accept-Encoding': 'identity' });
  return { editor, editorBundle, wasmBundle };
}
