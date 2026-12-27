// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { catalogEntry } from '../catalog/catalog';
import { entryLaunch } from '../catalog/discovery';
import { localizedServiceUrl } from '../catalog/locale-links';
import { reviewedFossProviders } from '../catalog/upstreams';
import { privacyLabels } from '../components/privacy-labels';
import type { PublicConfig } from '../config';
import { translate, type Language } from '../i18n';
import { routePath } from '../routes';
import { element } from '../utilities/dom';
import { appendPageCopy } from '../components/page-copy';
import { practicalGuidePath } from './guide-index';
import { tasks, taskPath, type Task } from './task-index';

interface Practice {
  files: string[];
  action: string;
  check: string;
  limit: string;
  size: string;
  verified: string;
  scope: string;
  related: Task['id'][];
  operation?: string;
}

function example(id: Task['id'], lang: Language): Practice {
  const say = (en: string, es: string) => lang === 'es' ? es : en;
  const scan = 'scan-' + lang + '.pdf';
  const picture = 'fictional-image.jpg';
  const pdf = { verified: '2026-12-22', scope: say('Isolated Chromium run with a sample PDF and a download.', 'Prueba aislada con un PDF de ejemplo y una descarga en Chromium.') };
  switch (id) {
    case 'merge': return {
      ...pdf, operation: 'merge-pdf.html', files: ['pdf-'+lang+'-a.pdf','pdf-'+lang+'-b.pdf'], size: '7.5 MB',
      action: say('Add both PDFs. Put A first and B second, choose Merge PDFs and save a new file.', 'Agregá los dos PDF. Poné A antes de B, elegí Fusionar PDF y guardá el archivo nuevo.'),
      check: say('Reopen the download in a PDF reader. Look for exactly two pages, A followed by B. Check the edges for missing text.', 'Reabrí la descarga en un lector de PDF. Buscá dos páginas, primero A y luego B. Revisá que no falte texto en los bordes.'),
      limit: say('Use unlocked PDFs. Keep any signed originals. Merging changes the document and can invalidate signatures.', 'Usá PDF sin contraseña. Conservá los originales firmados. Unirlos cambia el documento y puede invalidar las firmas.'),
      related: ['split','compress','send'],
    };
    case 'ocr': return {
      ...pdf, operation: 'ocr-pdf.html', files: [scan], size: say('14 MB (English) / 13.3 MB (Spanish)', '14 MB (inglés) / 13,3 MB (español)'),
      action: say('Select the scanned PDF, choose English for this notice, run OCR and save the searchable PDF.', 'Elegí el PDF escaneado, seleccioná español para este aviso, ejecutá el OCR y guardá el PDF con texto.'),
      check: say('Reopen the PDF, search for “24” and copy a sentence. Compare the number of books, date and accents with the scan.', 'Reabrí el PDF, buscá “24” y copiá una oración. Compará la cantidad de libros, la fecha y las tildes con el escaneo.'),
      limit: say('Choose English or Spanish for the document separately from the interface. Language data downloads on first use. Try one upright page at a time. Handwriting can be misread.', 'Elegí inglés o español según el documento, aparte del idioma de la pantalla. La primera vez se descargan datos del idioma. Probá una página derecha por vez. La letra manuscrita puede dar errores.'),
      related: ['split','compress','merge'],
    };
    case 'compress': return {
      ...pdf, operation: 'compress-pdf.html', files: [scan], size: '9 MB',
      action: say('Open the scanned notice. Start with moderate compression and save the copy under a different name.', 'Abrí el aviso escaneado. Empezá con una compresión moderada y guardá la copia con otro nombre.'),
      check: say('Compare both file sizes. Zoom in on the date and small print. Keep the smaller PDF only if every line is still legible.', 'Compará cuánto pesa cada archivo. Ampliá la fecha y la letra pequeña. Usá el PDF más liviano solo si todavía se leen todas las líneas.'),
      limit: say('A text-only or already optimized PDF can get larger. Check the form’s actual byte limit. Keep a signed PDF unchanged.', 'Un PDF de texto o ya optimizado puede aumentar de tamaño. Consultá el límite del formulario. Conservá intactos los PDF firmados.'),
      related: ['ocr','image','send'],
    };
    case 'split': return {
      ...pdf, operation: 'split-pdf.html', files: ['booklet-eight-pages.pdf'], size: '4.6 MB',
      action: say('Open the eight-page PDF. Enter the range 2-3, extract it and save the result separately.', 'Abrí el PDF de ocho páginas. Escribí el rango 2-3, extraelo y guardá el resultado por separado.'),
      check: say('Open the new PDF. It should have two pages corresponding to the second and third thumbnails in the original.', 'Abrí el PDF nuevo. Debe tener dos páginas que coincidan con la segunda y la tercera miniatura del original.'),
      limit: say('Count from the first PDF page, including any cover. Extracting pages does not remove sensitive details within them.', 'Contá desde la primera página del PDF, incluida la portada. Extraer páginas conserva los datos sensibles que estén en ellas.'),
      related: ['merge','ocr','send'],
    };
    case 'qr': return {
      verified:'2026-11-11', scope:say('Offline QR creation and export.', 'Creación y exportación de QR sin conexión.'),
      files: [], size:'1.1 MB',
      action: say('Load QR Tools online first. Disconnect, reopen the tool and choose Text. Type “Library 7 - Room B”, generate the code and save a PNG.', 'Abrí QR Tools con conexión. Desconectate, volvé a abrir la herramienta y elegí Texto. Escribí “Biblioteca 7 - Sala B”, generá el código y guardá un PNG.'),
      check: say('Read the PNG on this device or scan it from another screen. Check the exact text. Test again from paper at the intended print size.', 'Leé el PNG en este dispositivo o escanealo desde otra pantalla. Revisá el texto exacto. Repetí la prueba en papel al tamaño de impresión previsto.'),
      limit: say('PNG, SVG or PDF. The static code contains your text or URL. A destination can change or disappear. Offline use needs a compatible browser that retains site data.', 'PNG, SVG o PDF. El código estático contiene el texto o la URL. El destino puede cambiar o desaparecer. Para usarlo sin conexión, el navegador debe conservar los datos del sitio.'),
      related: ['board','image','send'],
    };
    case 'convert': return {
      size:'22 MB', verified:'2026-12-25', scope:say(
        'The PNG kept the original dimensions and matched the sampled pixels. Only the document and audio tests needed extra downloads. Markdown to DOCX loaded Pandoc (53 MB) and WAV to MP3 loaded FFmpeg (32 MB).',
        'El PNG conservó las dimensiones originales y los píxeles que comparamos. Solo las pruebas de documentos y audio necesitaron descargas adicionales. Para pasar de Markdown a DOCX se descargó Pandoc (53 MB) y de WAV a MP3, FFmpeg (32 MB).'),
      files:[picture],
      action: say('Select the practice JPEG, choose PNG, open the Convert tab and download the result. Extract the ZIP if you receive one.', 'Elegí el JPEG de práctica y seleccioná PNG. Abrí la pestaña Convert y descargá el resultado. Si recibís un ZIP, extraelo.'),
      check: say('Open the PNG. Confirm 1200 × 800 pixels and compare the lettering and colours with the JPEG.', 'Abrí el PNG. Confirmá que mida 1200 × 800 píxeles y compará las letras y los colores con el JPEG.'),
      limit: say('Available image, audio and document formats depend on your input. Server video conversion is off. PNG may be larger and cannot recover lost JPEG detail.', 'Los formatos de imagen, audio y documentos dependen de la entrada. La conversión de video en servidor está desactivada. Un PNG puede pesar más y no recupera detalles perdidos del JPEG.'),
      related: ['image','photo','send'],
    };
    case 'send': return {
      size:'1.9 MB', verified:'2026-11-11', scope:say('Direct transfer. Connectivity across every network is unverified.', 'Transferencia directa. La conexión puede variar según la red.'),
      files:['transfer-example.txt'],
      action: say('Open PairDrop on both devices. Confirm the other device’s name, select the text file and accept the transfer on the receiving device.', 'Abrí PairDrop en ambos dispositivos. Confirmá el nombre del otro equipo, seleccioná el archivo de texto y aceptá la transferencia en el destino.'),
      check: say('On the receiver, open the saved TXT and compare all three lines. Delete the practice copy on both devices when finished.', 'En el equipo receptor, abrí el TXT y compará las tres líneas. Al terminar, borrá la copia de práctica en ambos equipos.'),
      limit: say('Files keep their original format. Keep two WebRTC browsers awake and online. A restrictive network or a busy relay can interrupt a transfer. The receiver needs space to save the full file.', 'Los archivos conservan su formato. Mantené activos y conectados dos navegadores con WebRTC. Una red restrictiva o un retransmisor ocupado puede interrumpir el envío. El receptor necesita espacio para el archivo completo.'),
      related: ['compress','photo','image'],
    };
    case 'image': return {
      verified:'2026-12-22', scope:say('Compression of a 1200 × 800 practice image in isolated Chromium.', 'Compresión de una imagen de práctica de 1200 × 800 en Chromium aislado.'),
      files:[picture], size:'2 MB',
      action: say('Load the JPEG in OmniTools. Reduce quality a little and download a copy. Try to get below 60 KB.', 'Abrí el JPEG en OmniTools. Bajá un poco la calidad y descargá una copia. Intentá que pese menos de 60 KB.'),
      check: say('Read the file size in Properties. Reopen at full scale, check the text and verify that the dimensions still meet your form’s requirements.', 'Mirá el peso en Propiedades. Abrí la imagen al tamaño real, leé el texto y verificá las dimensiones que pide el formulario.'),
      limit: say('This exercise uses JPEG. Compression and resizing solve different problems. A smaller file can still be too wide for a form.', 'Este ejercicio usa JPEG. Comprimir reduce el peso. Si la imagen supera el ancho permitido, ajustá también sus dimensiones.'),
      related: ['convert','photo','compress'],
    };
    case 'photo': return {
      verified:'2026-10-07', scope:say('The test PNG lacked the sample EXIF Artist value. Opaque paint replaced the selected pixels.', 'El PNG de prueba ya no tenía el valor EXIF Artist del ejemplo. La pintura opaca reemplazó los píxeles elegidos.'),
      files:[picture], size:'0.2 MB',
      action: say('Open the fictional JPEG with Open Image. Choose Scrub Exif Data and acknowledge the message. Use Paint and Rectangle over “Alex Example” and “SAMPLE-123”, then press Save Image to save the PNG.', 'Abrí el JPEG ficticio con Open Image. Elegí Scrub Exif Data y aceptá el aviso. Con Paint y Rectangle tapá “Alex Example” y “SAMPLE-123” con pintura opaca y pulsá Save Image para guardar una copia en PNG.'),
      check: say('Reopen the PNG in another viewer. Zoom in on both patches. Inspect the exported metadata and check the background and reflections.', 'Reabrí el PNG en otro visor. Ampliá ambas zonas. Revisá los metadatos de la copia, el fondo y los reflejos.'),
      limit: say('JPEG input and PNG export were tested. Other identifying clues can remain. This exercise cannot guarantee anonymity in high-risk situations.', 'Se probó una entrada JPEG y una salida PNG. Pueden quedar otras pistas de identidad. Este ejercicio no garantiza el anonimato en situaciones de riesgo.'),
      related: ['convert','image','send'],
    };
    case 'board': return {
      verified:'2026-10-07', scope:say('Excalidraw drawing and PNG/SVG export.', 'Dibujo y exportación PNG/SVG en Excalidraw.'),
      files:['workshop-'+lang+'.excalidraw'], size:'5.2 MB',
      action: say('Open the sample .excalidraw board. Move a note, add a time and save an editable copy. Export a PNG for your group.', 'Abrí la pizarra .excalidraw de práctica. Mové una nota, agregá una hora y guardá una copia editable. Exportá un PNG para el grupo.'),
      check: say('Open the PNG and check the full agenda fits. Reopen the .excalidraw file and move a note to confirm it is editable.', 'Abrí el PNG y revisá que se vea toda la agenda. Volvé a abrir el archivo .excalidraw y mové una nota para comprobar que se pueda editar.'),
      limit: say('Use a larger screen for arranging shapes. A PNG or SVG export is for viewing. Save an editable file before clearing site data.', 'Una pantalla grande facilita ordenar las figuras. PNG o SVG sirven para ver el resultado. Guardá el archivo editable antes de borrar los datos del sitio.'),
      related: ['qr','image','send'],
    };
  }
}

function link(href: string, text: string, style = '') {
  const a = element('a', style, text); a.href = href; return a;
}

export function renderTask(id: string, lang: Language, config: PublicConfig, interactive = false) {
  const task = tasks.find(t => t.id === id)!;
  const entry = catalogEntry(task.tool)!;
  const provider = reviewedFossProviders[entry.providerId];
  const launch = entryLaunch(entry, lang, config);
  const info = example(task.id, lang);
  const es = lang === 'es';
  const main = element('main', 'page-shell task-guide task-detail');
  main.id = 'main-content'; main.tabIndex = -1;
  const header = element('header', 'page-header');
  header.append(link(routePath('home',lang), es ? 'Todas las herramientas' : 'All tools'), element('h1','',task.title[lang]),
    element('p','page-intro',task.description[lang]));
  const actions = element('div','guide-actions');
  if (launch) {
    const href = info.operation ? localizedServiceUrl(entry.providerId, launch.href, lang, '/'+info.operation) : launch.href;
    const a = link(href,(es ? 'Abrir herramienta' : 'Open the tool')+' · '+entry.upstreamProject, 'button task-launch');
    a.target = '_blank'; a.rel = 'noopener noreferrer';
    actions.append(a, element('span','', es ? 'Nueva pestaña' : 'New tab'));
  } else actions.append(element('p','notice',es ? 'Herramienta no disponible por ahora' : 'Tool currently unavailable'));
  const reader = task.id === 'qr' && catalogEntry('miniqr');
  const image = reader && entryLaunch(reader, lang, config);
  if (image) {
    const scan = link(image.href, es ? 'Leer una imagen con Mini QR' : 'Read an image with Mini QR', 'text-link');
    scan.target = '_blank';
    scan.rel = 'noopener noreferrer';
    actions.append(scan);
  }
  const size = es ? info.size.replace(/(\d)\.(\d)/g,'$1,$2') : info.size;
  const estimate = element('p','task-download', (es ? 'Descarga estimada de la herramienta · ' : 'Estimated tool download · ') + size);
  if (task.id === 'convert') estimate.append(es ? ' para convertir de JPEG a PNG por primera vez. Si tenés pocos datos, esperá a tener wifi.' : ' for your first JPEG to PNG conversion. Consider Wi-Fi on a limited data plan.');
  if (entry.limitation) header.append(element('p','task-caution',entry.limitation[lang]));
  header.append(estimate, actions, privacyLabels(entry.labels, key => translate(lang,key)));
  const summary = task.id === 'send' ? entry.dataFlow[lang] : task.id === 'qr'
    ? (es ? 'El navegador genera el código. Abrir el enlace guardado contacta al sitio de destino.' : 'The browser generates the code. Following an encoded link contacts its destination.')
    : (es ? 'En el proceso local probado, tu navegador procesa los archivos que elegís.' : 'In the tested local workflow, your input files are processed in your browser.');
  header.append(element('p','',summary));
  main.append(header);
  function section(title: string, body?: string) {
    const s = element('section','section prose'); s.append(element('h2','',title));
    if (body) s.append(element('p','',body));
    main.append(s); return s;
  }
  const practice = section(es ? 'Practicá con un ejemplo ficticio' : 'Try a fictional example');
  if (info.files.length) {
    const files = element('div','guide-links');
    for (const file of info.files) {
      const a = link('/examples/'+file, (es ? 'Descargar ' : 'Download ')+file); a.download = file; files.append(a);
    }
    practice.append(files);
  }
  practice.append(element('p','',info.action));
  section(es ? 'Comprobá el resultado' : 'Check the result',info.check);
  if (task.id === 'qr') {
    const preview = section(es ? 'Leé el contenido sin abrir el enlace' : 'Read the contents without opening the link');
    if (image) preview.append(element('p', '', es
      ? 'En Mini QR elegí Scan → Upload QR Code Image y seleccioná el PNG en tu dispositivo. La imagen se lee en el navegador.'
      : 'In Mini QR choose Scan → Upload QR Code Image and select the saved PNG. Your browser reads the image.'));
    if (launch) preview.append(element('p', '', es
      ? 'Para leer un código impreso o en otra pantalla, elegí Escanear Código QR → Iniciar Cámara en QR Tools y permití el acceso. Leé el resultado sin pulsar Abrir.'
      : 'For a printout or another screen, choose Scan QR Code → Start Camera in QR Tools and allow access. Read the result without pressing Open.'));
    preview.append(element('p', '', es
      ? 'Revisá la dirección completa antes de decidir si querés abrirla. Podés cerrar el lector sin visitar la página.'
      : 'Check the entire address before deciding whether to open it. You can close the reader without visiting the page.'));
  }
  const limits = section(es ? 'Formatos, dispositivo y descarga' : 'Formats, device and download',info.limit);
  limits.append(element('p','',es
    ? 'Usá un navegador actualizado con JavaScript. Probá primero el ejemplo si tenés poca memoria. Los ejemplos se explican en español. Algunos controles pueden aparecer en inglés.'
    : 'Use a current browser with JavaScript. Try the sample first on low-memory devices. The examples use English. Some tools follow your browser’s language settings.'));
  const measuredDay = task.id === 'convert' ? 25 : 22;
  limits.append(element('p','',es
    ? `Medimos los archivos de la herramienta en una prueba aislada el ${measuredDay} de diciembre de 2026. La caché, la compresión y el navegador pueden cambiar el consumo. Tu archivo se cuenta aparte.`
    : `We measured tool assets in an isolated test on ${measuredDay} December 2026. Caching, network compression and browser choice affect usage. The estimate excludes your file.`));
  if (task.id !== 'send') limits.append(element('p','',entry.dataFlow[lang]));
  const verification = section(es ? 'Qué probamos' : 'What we tested');
  verification.append(element('p','',info.verified+' · '+info.scope));
  const sources = element('div','guide-links');
  sources.append(link(entry.upstreamSourceUrl,entry.upstreamProject+' · '+(es ? 'Código fuente' : 'Source')),
    link(provider.licenseEvidenceUrls[0] || routePath('software',lang), entry.license),
    link(routePath('software',lang),es ? 'Versiones y cambios locales' : 'Versions and local changes'));
  verification.append(sources);
  const guide = task.guide === 'pdf' || task.guide === 'qr' ? routePath(task.guide,lang) : practicalGuidePath(task.guide,lang);
  const more = section(es ? 'Guía y tareas relacionadas' : 'Guide and related tasks');
  more.append(link(guide, es ? 'Ver la guía paso a paso' : 'Read the step-by-step guide'));
  if (task.id === 'qr') { const p = element('p'); p.append(link(routePath('offline',lang),es ? 'Preparar el uso sin conexión' : 'Prepare for offline use')); more.append(p); }
  const list = element('ul');
  for (const key of info.related) {
    const other = tasks.find(t => t.id === key)!;
    const li = element('li'); li.append(link(taskPath(other, lang), other.title[lang])); list.append(li);
  }
  more.append(list);
  appendPageCopy(more, config, { page: 'task', taskId: task.id, language: lang }, interactive);
  return main;
}
