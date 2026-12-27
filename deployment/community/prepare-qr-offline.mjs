import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
// Mechanical packaging patch. Keep the upstream cache strategy.
const root = process.argv[2];
if (!root) throw new Error('Pass the image webroot');
let html = readFileSync(`${root}/index.html`, 'utf8');
if (!html.includes('</body>')) throw new Error('QR HTML changed; review insertion');
const oldTitle = '<title data-i18n="title">QR Generator - Offline QR Code Generator | Create QR Codes Without Internet</title>';
if (!html.includes(oldTitle)) throw new Error('QR title changed; review metadata');
html = html.replace(oldTitle, '<title data-i18n="title">QR Generator · Utilibre</title>');
const oldDescription = "World's best offline QR Code Generator - Create QR codes for URLs, contacts, WiFi, payments and more without internet. Free, fast and secure PWA.";
if (!html.includes(`content="${oldDescription}"`)) throw new Error('QR description changed; review metadata');
html = html.replace(`content="${oldDescription}"`, 'content="Create and read QR codes in your browser. Export PNG, SVG or PDF and prepare the app for offline use."');
html = html.replace('</body>', '<script src="/js/utilibre-offline.js?v=p4" defer></script></body>');
// Use the application's existing data-i18n translation mechanism for options.
const choices = [
  ['128', 'size128', '128×128 — Small', '128×128 — Pequeño'],
  ['256', 'size256', '256×256 — Standard', '256×256 — Estándar'],
  ['512', 'size512', '512×512 — Large', '512×512 — Grande'],
  ['1024', 'size1024', '1024×1024 — HD', '1024×1024 — Alta resolución'],
  ['L', 'errorL', 'Low (7%) — More data', 'Baja (7 %) — Más datos'],
  ['M', 'errorM', 'Medium (15%) — Balanced', 'Media (15 %) — Equilibrada'],
  ['Q', 'errorQ', 'High (25%) — More robust', 'Alta (25 %) — Más resistente'],
  ['H', 'errorH', 'Maximum (30%) — Very robust', 'Máxima (30 %) — Muy resistente'],
];
for (const [value, key, en] of choices) {
  const pattern = new RegExp(`(<option value="${value}"(?: selected)?)>([^<]+)</option>`, 'g');
  if (!pattern.test(html)) throw new Error(`QR option changed: ${key}`);
  html = html.replace(pattern, `$1 data-i18n="choice.${key}">${en}</option>`);
}
for (const file of readdirSync(`${root}/js/langs`).filter(file => file.endsWith('.js'))) {
  const path = `${root}/js/langs/${file}`;
  let source = readFileSync(path, 'utf8');
  if (!source.includes('export default {')) throw new Error(`QR translations changed: ${file}`);
  if (['en.js', 'es.js'].includes(file)) {
    const title = /'title': '[^']*'/g;
    if ([...source.matchAll(title)].length !== 1) throw new Error(`QR translated title changed: ${file}`);
    source = source.replace(title, `'title': '${file === 'es.js' ? 'Generador QR' : 'QR Generator'} · Utilibre'`);
  }
  const entries = choices.map(([, key, en, es]) => `  ${JSON.stringify(`choice.${key}`)}: ${JSON.stringify(file === 'es.js' ? es : en)},`).join('\n');
  writeFileSync(path, source.replace('export default {', `export default {\n${entries}`));
}
// Both copies of the byte encoder reuse the previous character's trailing
// bytes. "Library 7 · Room B" can overflow or silently produce different text.
// Refuse drift before replacing the two pinned constructor bodies.
for (const [file, digest] of [
  ['qrcode.min.js', 'c541ef06327885a8415bca8df6071e14189b4855336def4f36db54bde8484f36'],
  ['qrcode-worker-compatible.js', '3fdc70893efe50ddc3eea595e6e49561da70f4813c4fe9dc6dae9efca2db4271'],
]) {
  const path = root + '/js/libs/' + file;
  const code = readFileSync(path, 'utf8');
  if (createHash('sha256').update(code).digest('hex') !== digest) throw Error('Review QR encoder ' + file);
  const from = code.indexOf('function a(a)');
  const to = code.indexOf('function b(a, b)') >= 0 ? code.indexOf('function b(a, b)') : code.indexOf('function b(a,b)');
  if (from < 0 || from >= to || !code.slice(from, to).includes('this.parsedData')) throw Error('Unexpected QR encoder');
  const bytes = 'function a(a){this.mode=c.MODE_8BIT_BYTE;this.data=a;this.parsedData=Array.from(new TextEncoder().encode(a))}\n';
  writeFileSync(path, code.slice(0, from) + bytes + code.slice(to));
}

function replaceChecked(source, before, after, count = 1) {
  if (source.split(before).length !== count + 1) throw Error('QR input changed near ' + before);
  return source.replaceAll(before, after);
}

let app = readFileSync(root + '/js/app.js', 'utf8');
app = replaceChecked(app, 'stream = await navigator.mediaDevices.getUserMedia', [
  "scannerResult.style.display = 'none';",
  "resultContent.textContent = '';",
  'stream = await navigator.mediaDevices.getUserMedia',
].join('\n\t\t\t\t'));
// A recognized symbol can contain bytes the decoder did not turn into
// text. Never invite the reader to open or copy a partial or empty result.
app = replaceChecked(app, 'resultContent.textContent = code.data;', [
  "const readable = !!code.data && !code.chunks.some(c => c.type === 'byte' && c.bytes.length && !c.text);",
  "const message = this.currentLanguage === 'es' ? 'No se pudo leer todo el texto. Probá con otro lector.' : 'Could not read the full text. Try another reader.';",
  'resultContent.textContent = readable ? code.data : message;',
  "scannerResult.querySelector('.result-actions').style.display = readable ? '' : 'none';",
].join('\n\t\t\t\t\t\t'));
app = replaceChecked(app, "this.showToast('success', this.t('scanner.success'));",
  "if (readable) this.showToast('success', this.t('scanner.success'));");
html = replaceChecked(html, 'id="resultContent"', 'id="resultContent" role="status" dir="auto"');
html = replaceChecked(html, '</head>', [
  '<style>@media (max-width: 480px) {',
  '.header .header-content, .header .nav { flex-wrap: wrap; height: auto; gap: .5rem; }',
  '.header .header-content { padding-block: .5rem; }',
  '}</style></head>',
].join('\n'));
const rev = '?v=utilibre-p6';
html = replaceChecked(html, 'href="js/app.js"', 'href="js/app.js' + rev + '"');
html = replaceChecked(html, 'js/app.js?v=utilibre-p2', 'js/app.js' + rev);
html = replaceChecked(html, 'js/libs/qrcode.min.js', 'js/libs/qrcode.min.js' + rev, 2);
app = replaceChecked(app, 'js/qr-worker.js?v=utilibre-p2', 'js/qr-worker.js' + rev);
app = replaceChecked(app, 'js/libs/qrcode.min.js', 'js/libs/qrcode.min.js' + rev);
const worker = readFileSync(root + '/js/qr-worker.js', 'utf8');
writeFileSync(root + '/js/qr-worker.js', replaceChecked(worker, 'libs/qrcode-worker-compatible.js', 'libs/qrcode-worker-compatible.js' + rev));
writeFileSync(root + '/js/app.js', app);
writeFileSync(`${root}/index.html`, html);
let sw = readFileSync(`${root}/sw.js`, 'utf8');
if (!sw.includes("const VERSION = '1.0.1-utilibre-p2';") || !sw.includes('const STATIC_FILES = [')) throw new Error('QR worker changed; review patch');
sw = sw.replace("const VERSION = '1.0.1-utilibre-p2';", "const VERSION = '1.0.1-utilibre-p6';").replace('const STATIC_FILES = [', "const STATIC_FILES = [\n  '/js/utilibre-offline.js?v=p4',");
// Failed preparation must not activate an incomplete replacement worker.
sw = sw.replace("console.error('Error during install:', error);", "console.error('Error during install:', error); throw error;");
sw = sw.replace('const STATIC_FILES = [', "const STATIC_FILES = [\n  '/js/libs/FileSaver.min.js',");
sw = replaceChecked(sw, '/js/app.js?v=utilibre-p2', '/js/app.js' + rev);
sw = replaceChecked(sw, '/js/qr-worker.js?v=utilibre-p2', '/js/qr-worker.js' + rev);
sw = replaceChecked(sw, '/js/libs/qrcode.min.js', "/js/libs/qrcode.min.js" + rev + "',\n  '/js/libs/qrcode-worker-compatible.js" + rev);
// Cache.addAll rejects repeated requests and leaves the previous worker active.
const files = sw.match(/const STATIC_FILES = (\[[^;]+\]);/);
if (!files) throw Error('Review QR offline manifest');
const paths = JSON.parse(files[1].replaceAll("'", '"'));
if (new Set(paths).size !== paths.length) throw Error('Duplicate QR offline asset');
writeFileSync(`${root}/sw.js`, sw);
