// Describe this local-only installation, preserving upstream attribution.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

// Each converter owns its successful promise for this page. A failed transfer
// is retryable. Keep Pandoc out of both CacheStorage and the HTTP cache.
export const lazy = (url, bytes, blob) => [
  'private asset?: Promise<'+(blob?'string':'ArrayBuffer')+'>;',
  'private engine() {',
  '  return this.asset ??= fetch("'+url+'", {cache:"no-store",redirect:"error",credentials:"omit"})',
  '    .then(async response => {',
  '      if (!response.ok) throw Error("engine unavailable");',
  '      const bytes = await response.arrayBuffer();',
  '      if (bytes.byteLength !== '+bytes+' || !WebAssembly.validate(bytes)) throw Error("invalid engine");',
  blob?'      return URL.createObjectURL(new Blob([bytes],{type:"application/wasm"}));':'      return bytes;',
  '    }).catch(error => { this.asset = undefined; throw error; });',
  '}',
].join('\n');

if (import.meta.main) integrate();

function integrate() {
// Reject source drift before writing any file. These are the reviewed c7b9f39 inputs.
const inputs = {
  'src/lib/converters/pandoc/pandoc.svelte.ts':'9650d23f1086a119b654aab0769c5c40c3da6129e041f6306db326bc2ff66997',
  'src/lib/converters/ffmpeg/ffmpeg.svelte.ts':'180d8ffe763c2eba7a534a4f7d3cf2f5a7352a0b034c7704ea32893d9d7721ec',
  'static/sw.js':'4a31cd14112f0404c792d940c537f2ee31f5c6deea926d3db860bd89a49f2a53',
  'src/lib/sections/settings/vertdSettings.svelte.ts':'e4ac783c2a37d4920e54ca9f50238a3eb003c7cbbea0724de97d3e32306de873',
  'project.inlang/settings.json':'4cccb0862729da271d1477c97d945f098160b73cbc68651b0261858235795d20',
  'messages/en.json':'1d77ab3e757a9987bdaae6825f46b25dbe89dac4abb25d335766d49fcdf08f0d',
  'messages/es.json':'b6c5acff8df4d67b3a3b5678e2c045705b9f4566f83b7c5b8517d6150fb16747',
  'LICENSE':'8486a10c4393cee1c25392769ddd3b2d6c242d6ec7928e1414efff7dfb2f07ef',
  'plugin-message-format.js':'e075989468c5ce0820ac0030044a645a3c979987348b1657b8af6d716b6ad704',
  'plugin-m-function-matcher.js':'0c15be7f8f267e645bc82d2f81cd0371efabd2908cb5a04140da6345f06a2d65',
};
for (const [file, hash] of Object.entries(inputs)) {
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), hash, file);
}
function patch(file, changes) {
  let text = readFileSync(file,'utf8');
  for(const [pattern, replacement] of changes){
    const matches = text.match(pattern);
    assert.equal(matches?.length,1,file);
    text = text.replace(pattern,()=>replacement);
    assert.ok(text.includes(replacement) && replacement !== matches[0],file);
  }
  writeFileSync(file,text);
}
patch('static/sw.js',[
  [/const WASM_FILES = \[[\s\S]*?\n\];/g,'const WASM_FILES = [];'],
  [/vert-wasm-cache-v3/g,'vert-wasm-cache-v4'],
]);
patch('project.inlang/settings.json',[
  [/https:\/\/cdn.jsdelivr.net\/npm\/@inlang\/plugin-message-format@4\/dist\/index.js/g,'./plugin-message-format.js'],
  [/https:\/\/cdn.jsdelivr.net\/npm\/@inlang\/plugin-m-function-matcher@2\/dist\/index.js/g,'./plugin-m-function-matcher.js'],
]);
patch('src/lib/sections/settings/vertdSettings.svelte.ts',[
  [/export function useVertdSizeLimit\(\) \{\n\t(?!if \(DISABLE)/g,
    'import { DISABLE_ALL_EXTERNAL_REQUESTS } from "$lib/util/consts";\nexport function useVertdSizeLimit() {\n\tif (DISABLE_ALL_EXTERNAL_REQUESTS) return;\n\t'],
]);
const constructor = [/if \(!browser\) return;\s+[\s\S]*?\t\t\}\)\(\);/g,'this.status = "ready";'];
const imports = [/import \{ ToastManager \} from "\$lib\/util\/toast.svelte";\n/g,''];
patch('src/lib/converters/pandoc/pandoc.svelte.ts',[
  imports,constructor,[/public wasm: ArrayBuffer = null!;/g,lazy('/pandoc.wasm',52892061,false)],
  [/this.trackConversion\(file\);\n\t\tconst worker/g,'const wasm = await this.engine();\n\t\tthis.trackConversion(file);\n\n\t\tconst worker'],
  [/wasm: this.wasm,/g,'wasm,'],
]);
patch('src/lib/converters/ffmpeg/ffmpeg.svelte.ts',[
  imports,constructor,[/private ffmpeg: FFmpeg = null!;/g,lazy('/ffmpeg/ffmpeg-core.wasm',32232419,true)],
  [/const baseURL =\s+"https:\/\/cdn.jsdelivr.net[\s\S]*?return ffmpeg;/g,
    'try {\n await ffmpeg.load({coreURL: location.origin + "/ffmpeg/ffmpeg-core.js",wasmURL: await this.engine()});\n return ffmpeg;\n} catch (error) { ffmpeg.terminate(); throw error; }'],
]);

const copy = {
  en: {
    processing: 'This Utilibre installation converts supported files on your device. Remote video conversion is disabled. Available formats and file sizes depend on your browser and device memory. Download important results before closing the page.',
    privacy: 'This is an independently hosted VERT installation. Selected files are processed in your browser; there is no file-upload endpoint. The web host and HTTPS edge receive ordinary page and asset requests, including network metadata. Browser caches and preferences may remain on your device. Embedded analytics, remote conversion and payment scripts are disabled.',
    analytics: 'Embedded analytics are disabled in this installation. This does not mean that network requests to the website or HTTPS edge are invisible.',
    errors: 'Remote conversion and automatic error uploads are disabled here. If a conversion fails, try a smaller file or another supported format.',
    donations: 'There is no embedded payment processor in this installation. Any upstream support links fund the VERT developers, not Utilibre.',
    local: 'Your browser can retain preferences and processing code. Clear site data in your browser to remove them. Utilibre does not keep a server-side copy of your work.',
    video: 'Browser conversion only; remote video processing is disabled.',
  },
  es: {
    processing: 'Esta instalación de Utilibre convierte los archivos compatibles en tu dispositivo. La conversión remota de video está desactivada. Los formatos y tamaños disponibles dependen de tu navegador y de la memoria de tu dispositivo. Descargá los resultados importantes antes de cerrar la página.',
    privacy: 'Esta es una instalación independiente de VERT. Los archivos que elegís se procesan en tu navegador; no hay un servicio para subirlos. El alojamiento web y el servidor HTTPS reciben las solicitudes normales de páginas y recursos, incluidos los datos de conexión. Tu dispositivo puede conservar cachés y preferencias. Las estadísticas integradas, la conversión remota y los scripts de pago están desactivados.',
    analytics: 'Las estadísticas integradas están desactivadas en esta instalación. Esto no significa que las conexiones al sitio o al servidor HTTPS sean invisibles.',
    errors: 'La conversión remota y el envío automático de errores están desactivados. Si una conversión falla, probá con un archivo más pequeño o con otro formato compatible.',
    donations: 'Esta instalación no incluye un procesador de pagos. Los enlaces de apoyo al proyecto original financian a quienes desarrollan VERT, no a Utilibre.',
    local: 'Tu navegador puede conservar preferencias y código de procesamiento. Para quitarlos, borrá los datos del sitio en tu navegador. Utilibre no guarda una copia de tu trabajo en el servidor.',
    video: 'Solo conversión en el navegador; el procesamiento remoto de video está desactivado.',
  },
};
for (const [locale, text] of Object.entries(copy)) {
  const path = `messages/${locale}.json`;
  const data = JSON.parse(readFileSync(path, 'utf8'));
  data.upload.subtitle = text.processing;
  data.upload.cards.video_server_processing = text.video;
  data.upload.tooltip.video_server_processing = text.video;
  data.about.why.description = text.processing;
  data.privacy.summary.description = text.privacy;
  data.privacy.conversions.description = text.processing;
  data.privacy.analytics.description = text.analytics;
  data.privacy.donations.description = text.donations;
  data.privacy.local_storage.description = text.local;
  data.privacy.conversion_errors.description = text.errors;
  data.privacy.conversion_errors.footer = text.errors;
  // Do not leave an apparent list of data that this build automatically uploads.
  for (const key of Object.keys(data.privacy.conversion_errors)) {
    if (key.startsWith('list_')) data.privacy.conversion_errors[key] = '';
  }
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
}
}
