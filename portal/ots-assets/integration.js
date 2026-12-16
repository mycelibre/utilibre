/* global $, OpenTimestamps, Proof, Hashes, Document, stamp, string2Bin, bytesToHex, hexToBytes, document, URL, Blob, fetch, AbortSignal, TextDecoder */
const t = (en, es) => document.documentElement.lang === 'es' ? es : en;
const calendars = ['https://alice.btc.calendar.opentimestamps.org', 'https://bob.btc.calendar.opentimestamps.org'];
const { Ops, Notary, DetachedTimestampFile } = OpenTimestamps;
const get = id => document.getElementById(id);
const sampleHeader = '02000000b96394585a281b7e5f438fd1c9ed492645a1fd61cb3802040000000000000000007ee445d23ad061af4a36b809501fab1ac4f2d7e7a739817dd0cbb7ec661b8a1e376755f58616186272def6';
let busy = false;

function status(message, error = false) {
  get('statuses').textContent = message;
  get('statuses').classList.toggle('error', error);
}

function lock(value) {
  busy = value;
  $('input, button').prop('disabled', value);
}

function done(message, error = false) {
  lock(false);
  status(message, error);
}

function clearResult() {
  get('update').hidden = get('create').hidden = get('download').hidden = true;
  if (get('download').href) URL.revokeObjectURL(get('download').href);
  get('download').removeAttribute('href');
}

function startRead(file, first) {
  if (!file || busy || (!first && !Proof.exist())) return false;
  clearResult();
  const proof = first && Proof.isValid(file.name);
  if (first) {
    Document.init();
    Proof.init();
    $('#stamped_holder').hide().find('.filename,.filesize').text('');
    $('#stamped_holder .hash').text(t('Choose the original file', 'Elegí el archivo original'));
    get('extras').hidden = !proof;
    get('manifest').value = get('header').value = '';
  }
  if (proof ? (!file.size || file.size > 32768) : file.size > 64 * 1024 * 1024) {
    status(t('Choose a file up to 64 MiB or a nonempty .ots proof up to 32 KiB.', 'Elegí un archivo de hasta 64 MiB o una prueba .ots de hasta 32 KiB con contenido.'), true);
    return false;
  }
  lock(true);
  return true;
}

function readError() {
  Proof.init();
  Document.init();
  clearResult();
  $('#stamped_holder').hide();
  get('extras').hidden = true;
  done(t('Could not read the file. Choose a valid SHA-256 .ots proof or an original document.',
    'No se pudo leer el archivo. Elegí una prueba .ots de SHA-256 válida o un documento original.'), true);
}
function hashing(progress) { status(t('Calculating SHA-256… ', 'Calculando SHA-256… ') + progress); }
function validateReceipt() {
  if (!Proof.data || Proof.getHashType() !== 'SHA256' || Proof.getHash().length !== 64) throw new Error();
}
function afterRead() {
  lock(false);
  if (!Proof.exist()) {
    get('create').hidden = false;
    return status(t('File ready. Create a timestamp online or choose a .ots proof above to verify it.',
      'Archivo listo. Podés crear un sello en línea o elegir arriba una prueba .ots para verificarla.'));
  }
  if (!Document.exist()) return status(t('Now choose the original file.', 'Ahora elegí el archivo original.'));
  check();
}

// Batch inclusion uses the same OpenTimestamps operations as a detached proof.
// The .ots binds to the root digest itself, never a printable hex string.
async function batchRoot(hash, file) {
  if (!file) return hash;
  if (file.size > 16384) throw new Error();
  const m = JSON.parse(await file.text());
  const digest = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
  if (m.schema !== 'utilibre-merkle-v1' || m.sha256 !== hash || !digest(m.root) ||
      !Array.isArray(m.path) || m.path.length > 64) throw new Error();
  let value = hexToBytes(hash);
  for (const step of m.path) {
    if (!digest(step.sha256) || !['left', 'right'].includes(step.side)) throw new Error();
    const Join = step.side === 'left' ? Ops.OpPrepend : Ops.OpAppend;
    value = new Ops.OpSHA256().call(new Join(hexToBytes(step.sha256)).call(value));
  }
  if (bytesToHex(value) !== m.root) throw new Error();
  return m.root;
}

async function bitcoinHeader(file) {
  if (!file) return null;
  if (file.size > 256) throw new Error();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 80) return bytes;
  const text = new TextDecoder().decode(bytes).trim();
  if (!/^[a-f0-9]{160}$/i.test(text)) throw new Error();
  return new Uint8Array(hexToBytes(text));
}

// Replace the upstream explorer transport with a local header. Keep upstream's
// merkle-root comparison. Header provenance and chain membership are separate.
OpenTimestamps.verifyAttestation = async (attestation, msg, { header }) => {
  if (!(attestation instanceof Notary.BitcoinBlockHeaderAttestation)) throw new Error();
  if (!header && attestation.height !== 358391) throw new Error();
  const bytes = header || new Uint8Array(hexToBytes(sampleHeader));
  const attestedTime = attestation.verifyAgainstBlockheader(msg.slice().reverse(), {
    merkleroot: bytesToHex(bytes.slice(36, 68).reverse()),
    time: new DataView(bytes.buffer).getUint32(68, true),
  });
  return { chain: 'bitcoin', height: attestation.height, attestedTime };
};

async function check() {
  clearResult();
  lock(true);
  let error = t('The manifest does not match this file or the batch format.', 'El manifiesto no coincide con el archivo o el formato del lote.');
  try {
    const hash = await batchRoot(Hashes.get('SHA256'), get('manifest').files[0]);
    const receipt = DetachedTimestampFile.deserialize(string2Bin(Proof.data));
    if (hash !== bytesToHex(receipt.fileDigest())) return done(t('No match. Check the original file and any batch manifest.',
      'No coincide. Revisá el archivo original y el manifiesto del lote, si lo hay.'), true);
    error = t('Invalid header. Supply 80 bytes or 160 hexadecimal characters.', 'Encabezado inválido. Usá 80 bytes o 160 caracteres hexadecimales.');
    const header = await bitcoinHeader(get('header').files[0]);
    const prefix = get('manifest').files.length ? t('Batch path matches. ', 'La ruta del lote coincide. ') : t('File matches. ', 'El archivo coincide. ');
    const attestations = [...receipt.timestamp.allAttestations().values()];
    const blocks = attestations.filter(a => a instanceof Notary.BitcoinBlockHeaderAttestation).map(a => a.height);
    if (!blocks.length) {
      const pending = attestations.filter(a => a instanceof Notary.PendingAttestation);
      get('update').hidden = !lookups(receipt.timestamp).size || !pending.some(a => calendars.includes(a.uri));
      return done(prefix + (pending.length ? t('Pending. No Bitcoin block yet.', 'Pendiente. Todavía no hay bloque de Bitcoin.')
        : t('No supported Bitcoin attestation.', 'No hay una certificación de Bitcoin compatible.')));
    }
    if (!header && !blocks.includes(358391)) return done(prefix + t('Bitcoin header needed for block ', 'Falta el encabezado del bloque de Bitcoin ') + blocks.join(', ') + '.');
    error = prefix + t('Bitcoin header mismatch.', 'El encabezado de Bitcoin no coincide.');
    const { bitcoin } = await OpenTimestamps.verifyTimestamp(receipt.timestamp, { header });
    if (!bitcoin) throw new Error();
    const basis = header ? t('Supplied header matches. Check its source and height independently. ', 'El encabezado coincide. Comprobá su fuente y altura por separado. ')
      : t('Bitcoin header verified against the bundled copy. ', 'Encabezado de Bitcoin verificado con la copia incluida. ');
    done(prefix + basis + t('Block ', 'Bloque ') + bitcoin.height + ' · ' + new Date(bitcoin.timestamp * 1000).toISOString().replace('T', ' ').replace('.000Z', ' UTC'));
  } catch { done(error, true); }
}

// Bound the only two network operations. Never follow a proof-supplied URL.
function contact() {
  clearResult();
  lock(true);
  status(t('Contacting calendars…', 'Consultando los calendarios…'));
}
function calendarError() {
  get(Proof.exist() ? 'update' : 'create').hidden = false;
  done(t('No new proof received. Keep your files and try again later.', 'No se recibió una prueba nueva. Conservá tus archivos y probá más tarde.'), true);
}
function download(name, bytes) {
  const link = get('download');
  link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }));
  link.download = Proof.isValid(name) ? name : name + '.ots';
  link.hidden = false;
  link.click();
}
async function requestCalendar(url, value, submit) {
  if (!calendars.includes(url) || (value.length !== 32 && (submit || value.length !== 44))) throw new Error();
  const response = await fetch(url + (submit ? '/digest' : '/timestamp/' + bytesToHex(value)), {
    method: submit ? 'POST' : 'GET', body: submit ? new Uint8Array(value) : undefined,
    headers: { Accept: 'application/vnd.opentimestamps.v1', 'Content-Type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(12000), credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
  });
  if (!response.ok) throw new Error();
  const reader = response.body.getReader();
  const bytes = [];
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if (part.value.length + bytes.length > 10000) { await reader.cancel(); throw new Error(); }
    bytes.push(...part.value);
  }
  const context = new OpenTimestamps.Context.StreamDeserialization(bytes);
  const proof = OpenTimestamps.Timestamp.deserialize(context, value);
  context.assertEof();
  return proof;
}
const remote = OpenTimestamps.Calendar.RemoteCalendar.prototype;
remote.submit = function (value) { return requestCalendar(this.url, value, true); };
// Only look up salted commitments. Some calendars append a second nonce,
// hash again, then wrap that digest in a four-byte prefix and eight-byte suffix.
function lookups(timestamp) {
  const values = new Set();
  function visit(node, depth) {
    for (const [op, next] of node.ops) {
      if (!(op instanceof Ops.OpAppend) || op.arg.length !== 16) continue;
      for (const [hash, commit] of next.ops) {
        if (!(hash instanceof Ops.OpSHA256)) continue;
        values.add(bytesToHex(commit.msg));
        if (!depth) visit(commit, 1);
        for (const [prefix, prepended] of commit.ops) {
          if (!(prefix instanceof Ops.OpPrepend) || prefix.arg.length !== 4) continue;
          for (const [suffix, wrapped] of prepended.ops) {
            if (suffix instanceof Ops.OpAppend && suffix.arg.length === 8) values.add(bytesToHex(wrapped.msg));
          }
        }
      }
    }
  }
  visit(timestamp, 0);
  return values;
}
let lookup;
remote.getTimestamp = async function (value) {
  if (!lookup?.has(bytesToHex(value))) throw new Error();
  return requestCalendar(this.url, value, false);
};
get('create').onclick = () => {
  if (busy || Proof.exist() || !Document.exist()) return;
  try { stamp(Document.filename, Hashes.get('SHA256'), 'SHA256'); } catch { calendarError(); }
};
get('update').onclick = async () => {
  if (busy || !Proof.exist() || get('update').hidden) return;
  contact();
  try {
    const receipt = DetachedTimestampFile.deserialize(string2Bin(Proof.data));
    lookup = lookups(receipt.timestamp);
    const requested = new Set();
    const changed = await OpenTimestamps.upgrade(receipt, { whitelist: {
      contains(url) { return calendars.includes(url) && !requested.has(url) && requested.add(url); },
    } });
    if (!changed) throw new Error();
    download(Proof.filename, receipt.serializeToBytes());
    done(t('Save the updated proof and check it again.', 'Guardá la prueba actualizada y volvé a verificarla.'));
  } catch { calendarError(); } finally { lookup = undefined; }
};
$('#manifest, #header').on('change', () => {
  if (!busy && Document.exist() && Proof.exist()) check();
});
$('input').on('click', event => { if (!['manifest', 'header'].includes(event.target.id)) event.target.value = ''; });

// Hooks consumed by the upstream handlers in the assembled ES module.
export { startRead, readError, hashing, validateReceipt, afterRead };
