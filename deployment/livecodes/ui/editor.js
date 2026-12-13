import { createPlayground } from '/livecodes-sdk.js';

const language = document.documentElement.lang;
const spanish = language === 'es';
const status = document.getElementById('status');
const open = document.getElementById('open');
const download = document.getElementById('download');
const fileInput = document.getElementById('file');
const sample = spanish ? '<h1>Hola, mundo</h1>' : '<h1>Hello, world</h1>';
const maxImportBytes = 2 * 1024 * 1024;

function showStatus(en, es) {
  status.textContent = spanish ? es : en;
}

function exportHtml(result) {
  const page = new DOMParser().parseFromString(result, 'text/html');
  // Omit the upstream iframe bridge from a document opened outside the editor.
  for (const script of page.querySelectorAll('script[data-env="development"][src]')) {
    if (script.getAttribute('src').startsWith(location.origin + '/workspace-v49-p2/livecodes/result-utils.')) {
      script.remove();
    }
  }
  return '<!doctype html>\n' + page.documentElement.outerHTML;
}

async function start() {
  let timeout;
  const playground = await Promise.race([
    createPlayground('#playground', {
      appUrl: new URL('/workspace-v49-p2/', location.origin).href,
      loading: 'eager',
      params: { disableAI: true },
      config: {
        mode: 'lite',
        appLanguage: language,
        htmlAttrs: { lang: language },
        languages: ['html', 'css', 'javascript'],
        allowLangChange: false,
        editor: 'codejar',
        theme: 'dark',
        autoupdate: true,
        recoverUnsaved: false,
        markup: { language: 'html', content: sample },
        tools: { enabled: [], status: 'none' },
      },
    }),
    new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Editor initialization timeout')), 20000);
    }),
  ]).finally(() => clearTimeout(timeout));

  open.disabled = false;
  download.disabled = false;
  showStatus('Edits stay in this tab. Download a copy before leaving.', 'Los cambios quedan en esta pestaña. Descargá una copia antes de salir.');

  open.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    if (!/\.html?$/i.test(file.name) || file.size > maxImportBytes) {
      showStatus('Choose an .html or .htm file up to 2 MB.', 'Elegí un archivo .html o .htm de hasta 2 MB.');
      return;
    }
    open.disabled = download.disabled = true;
    try {
      const current = await playground.getCode();
      const changed = current.markup.content !== sample || current.style.content || current.script.content;
      if (changed && !confirm(spanish ? '¿Reemplazar el código actual con este archivo?' : 'Replace the current code with this file?')) return;
      await playground.setConfig({
        markup: { language: 'html', content: await file.text() },
        style: { language: 'css', content: '' },
        script: { language: 'javascript', content: '' },
      });
      await playground.run();
      showStatus('HTML file opened.', 'Archivo HTML abierto.');
    } catch {
      showStatus('Could not open this file. Copy its HTML into the editor instead.', 'No se pudo abrir el archivo. Copiá su HTML en el editor.');
    } finally {
      open.disabled = download.disabled = false;
    }
  });

  download.addEventListener('click', async () => {
    download.disabled = true;
    try {
      const { result } = await playground.getCode();
      const url = URL.createObjectURL(new Blob([exportHtml(result)], { type: 'text/html;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'index.html';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      showStatus('HTML download started.', 'Descarga del HTML iniciada.');
    } catch {
      showStatus('Could not download. Copy your code to keep it.', 'No se pudo descargar. Copiá tu código para conservarlo.');
    } finally {
      download.disabled = false;
    }
  });
}

start().catch(() => {
  showStatus('LiveCodes could not load. Reload this page to try again.', 'LiveCodes no pudo cargar. Recargá esta página para volver a intentar.');
});
