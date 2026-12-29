// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { PublicConfig } from '../config';
import type { Language } from '../i18n';
import { routePath } from '../routes';
import { actionButton, element, type Translate } from '../utilities/dom';
import { practicalGuidePath } from './guide-index';
import { redaction } from './redaction';
import { tasks, taskPath } from './task-index';

const record = 'https://github.com/mycelibre/utilibre/blob/8900196bea919f3df167be9af8e6c000bb23dae6/';
const input = 'https://example.invalid/visible?utm_source=sample\nmailto:PRIVATE-test@example.invalid';

function link(href: string, label: string) {
  const a = element('a', 'text-link', label);
  a.href = href;
  if (href.startsWith('/examples/')) a.setAttribute('download', '');
  if (href.startsWith('https://')) a.rel = 'noreferrer';
  return a;
}

function papers(lang: Language) {
  return ['a', 'b'].map(letter => link(`/examples/pdf-${lang}-${letter}.pdf`, 'PDF ' + letter.toUpperCase()));
}

function steps(items: string[]) {
  const ol = element('ol');
  for (const text of items) ol.append(element('li', '', text));
  return ol;
}

function block(id: string, label: string, title: string) {
  const article = element('article', 'section lesson');
  article.id = id;
  article.tabIndex = -1;
  const header = element('header');
  header.append(element('p', 'lesson-label', label), element('h2', '', title));
  const body = element('div', 'prose');
  article.append(header, body);
  return { article, body };
}

function experiments(main: HTMLElement, lang: Language) {
  const es = lang === 'es';
  const date = es ? '26 dic 2026' : '26 Dec 2026';
  const cleaner = block('cleaner', date + ' · URL Parameter Cleaner 1.3.2-p2',
    es ? '¿Qué queda en un informe de enlaces?' : 'What survives in a redacted link report?');
  const example = element('figure', 'test-sample');
  example.append(element('figcaption', '', es ? 'Copiá estas dos líneas. No abras los enlaces.' : 'Copy both lines. Leave the links unopened.'),
    element('pre', '', input));
  const links = element('p', 'guide-links');
  links.append(link(practicalGuidePath('link-cleaner', lang), es ? 'Abrir la guía del limpiador' : 'Open the Cleaner guide'),
    link(record + 'deployment/link-cleaner/check.mjs', es ? 'Prueba en Chromium' : 'Chromium test'),
    link(record + 'docs/records/link-cleaner-2026-12-26.md', es ? 'Cómo repetir la prueba aislada' : 'Isolated test instructions'));
  cleaner.body.append(element('p', 'lesson-result', es
    ? 'La versión anterior podía guardar el correo de una línea rechazada, incluso al ocultar los datos. Revisá los informes que ya descargaste.'
    : 'The previous version could keep an email address from a rejected line even with redaction on. Check reports you already downloaded.'),
  example, steps(es ? [
    'Abrí el limpiador desde la guía. Pegá las dos líneas y elegí “Review cleaned URLs”.',
    'Dejá activada la opción para ocultar datos. Elegí “Export audit JSON” y abrí el archivo en un editor de texto.',
    'Buscá PRIVATE-test en todo el archivo. No debería aparecer. En la línea rechazada deberías leer [REDACTED INVALID INPUT]. La ruta /visible sigue en el informe.',
  ] : [
    'Open the Cleaner from the guide. Paste both lines and choose “Review cleaned URLs”.',
    'Leave redaction on. Choose “Export audit JSON” and open the download in a text editor.',
    'Search the whole file for PRIVATE-test. It should be absent. Look for [REDACTED INVALID INPUT] on the rejected row. The path /visible remains.',
  ]), element('p', '', es
    ? 'En Chromium probamos siete líneas rechazadas y una válida. La versión corregida ocultó las siete. Ninguna solicitud llegó a los destinos pegados. El informe todavía puede revelar sitios, rutas y nombres de parámetros.'
    : 'We tested seven rejected lines and one valid link in Chromium. The fix masked all seven. No request reached a pasted destination. Site names, paths and parameter names can still identify people.'), links);

  const pdf = block('pdf', (es ? '22 dic 2026' : '22 Dec 2026') + ' · BentoPDF',
    es ? '¿Podés unir dos PDF sin acceso a internet?' : 'Can you merge two PDFs without internet access?');
  const samples = element('p', 'guide-links');
  samples.append(...papers(lang), link(routePath('pdf', lang), es ? 'Guía para unir PDF' : 'PDF merge guide'));
  const sources = element('p', 'guide-links');
  sources.append(link(record + 'docs/records/browser-workflows-2026-12-22.md', es ? 'Método y resultados' : 'Method and results'),
    link(record + 'deployment/intranet/images.json', es ? 'Versiones de las imágenes' : 'Pinned image versions'));
  pdf.body.append(element('p', 'lesson-result', es
    ? 'Sí, en la prueba aislada. Chromium cargó BentoPDF desde un servidor en la misma máquina y guardó dos páginas. La máquina no tenía acceso a internet.'
    : 'Yes, in the isolated test. Chromium loaded BentoPDF from a server on the same machine and saved two pages. That machine had no route to the internet.'),
  samples, steps(es ? [
    'Descargá A y B. En un perfil de prueba, abrí la pestaña Red de las herramientas de desarrollo y conservá el registro mientras recargás la herramienta.',
    'Uní A y B en ese orden. Abrí el resultado en otro visor y revisá los cuatro bordes de ambas páginas.',
    'Revisá los destinos, métodos y datos enviados durante la operación. No publiques el registro de red. Para repetir el aislamiento, seguí el método técnico.',
  ] : [
    'Download A and B. In a test browser profile, open the developer tools Network tab and preserve its log while you reload the tool.',
    'Merge A and B in that order. Open the download in another viewer and check all four edges of both pages.',
    'Inspect destinations, methods and request data during the merge. Keep network logs private. Follow the technical method to reproduce the isolation.',
  ]), element('p', '', es
    ? 'En la prueba solo observamos solicitudes GET al servidor local. Eso no garantiza que la página pública arranque sin conexión. Mirar el método de una solicitud tampoco basta para saber qué datos contiene.'
    : 'We observed only GET requests to the local server. This does not establish that the public site can start offline. A request method alone cannot tell you what data it carries.'), sources);
  const feedback = element('p', 'section');
  feedback.append(es ? '¿Te dio otro resultado? Contanos qué versión usaste y qué cambió. No adjuntés archivos ni registros. ' : 'Got a different result? Tell us the version and what changed. Leave out files and logs. ',
    link(routePath('security', lang), es ? 'Cómo informar un problema de seguridad en privado' : 'How to report a security issue privately'));
  main.append(cleaner.article, pdf.article, feedback);
}

function workshops(main: HTMLElement, lang: Language, origin: string) {
  const es = lang === 'es';
  const lessons = [
    {
      id: 'photo', minutes: 10,
      title: es ? '¿Qué revela tu foto?' : 'What does your photo reveal?',
      files: [link('/examples/fictional-image.jpg', es ? 'Foto ficticia (JPEG)' : 'Practice photo (JPEG)')],
      directions: es ? [
        'Descargá la foto ficticia. En Image Scrubber elegí Open Image y seleccioná el JPEG. Revisá los metadatos y pulsá Scrub Exif Data. Aceptá el aviso.',
        'Elegí Paint y Rectangle. Arrastrá un rectángulo opaco sobre “Alex Example” y “SAMPLE-123”. Pulsá Save Image.',
        'Abrí el PNG en otro visor y amplialo. Si se lee alguna pista, volvé a taparla. El JPEG original conserva sus datos.',
      ] : [
        'Download the practice photo. In Image Scrubber choose Open Image and select the JPEG. Read the metadata, press Scrub Exif Data and acknowledge the message.',
        'Choose Paint and Rectangle. Drag an opaque rectangle over “Alex Example” and “SAMPLE-123”. Press Save Image.',
        'Reopen the PNG in another viewer and zoom in. If you can read either clue, cover it again. The original JPEG still contains its data.',
      ],
      question: es ? 'Aunque quités el GPS, ¿un rótulo podría revelar el lugar? Este ejercicio no garantiza el anonimato.'
        : 'Even without GPS data, could a sign give away the location? This exercise cannot guarantee anonymity.',
    },
    {
      id: 'merge', minutes: 10,
      title: es ? '¿Dónde quedó la copia?' : 'Where did the copy go?',
      files: papers(lang),
      directions: es ? [
        'Guardá los PDF de práctica A y B en una carpeta vacía. Abrí BentoPDF desde la actividad y seleccioná los dos archivos.',
        'Revisá el orden y elegí Fusionar PDF. Guardá el resultado en la misma carpeta. Abrilo y confirmá que A aparezca antes de B.',
        'Cerrá la pestaña y buscá los tres archivos en la carpeta. Al terminar, borrá solo tus copias de práctica.',
      ] : [
        'Save practice PDFs A and B in an empty folder. Open BentoPDF from the activity and select both files.',
        'Check the order and choose Merge PDFs. Save the result to the same folder. Open it and confirm that A comes before B.',
        'Close the tab and find all three files in that folder. When done, remove only your practice copies.',
      ],
      question: es ? '¿Qué archivos quedaron al cerrar el navegador? Borrar el historial de descargas puede dejar los archivos en el equipo.'
        : 'What remained after you closed the browser? Clearing download history can leave the files on the computer.',
    },
    {
      id: 'qr', minutes: 5,
      title: es ? 'Leé el QR antes de abrirlo' : 'Read the QR code before opening it',
      files: [],
      directions: es ? [
        'En QR Tools elegí URL, escribí https://example.org/taller y pulsá Generar QR. Descargá el PNG.',
        'En el mismo dispositivo, abrí Mini QR y elegí Scan → Upload QR Code Image. Seleccioná el PNG para ver el contenido.',
        'Si preferís usar otro dispositivo, mostrá el PNG en pantalla. En QR Tools elegí Escanear Código QR → Iniciar Cámara y permití el acceso.',
        'Compará la dirección completa con el ejemplo, incluida la ruta /taller. Terminá sin pulsar Abrir.',
      ] : [
        'In QR Tools choose URL, type https://example.org/taller and press Generate QR. Download the PNG.',
        'On the same device, open Mini QR and choose Scan → Upload QR Code Image. Select the PNG to see its contents.',
        'Alternatively, display the PNG on screen. On a second device, open QR Tools and choose Scan QR Code → Start Camera. Allow camera access.',
        'Compare the entire address with the example, including /taller. Finish without pressing Open.',
      ],
      question: es ? '¿Cómo cambiaría el resultado si otra persona controlara la página de destino? El código impreso seguiría igual.'
        : 'What could change if someone else took over the destination page? The printed code would stay the same.',
    },
  ] as const;
  for (const item of lessons) {
    const { article, body } = block(item.id, `Utilibre · ${item.minutes} min · ${es ? 'En parejas' : 'In pairs'}`, item.title);
    const task = tasks.find(task => task.id === item.id)!;
    const action = link(taskPath(task, lang), task.title[lang]);
    action.dataset.printUrl = origin + taskPath(task, lang);
    const links = element('p', 'guide-links');
    links.append(action, ...item.files);
    body.append(links, steps([...item.directions]), element('h3', '', es ? 'Para conversar' : 'Discuss together'),
      element('p', '', item.question),
      element('p', 'lesson-notes', es ? 'Anotá lo que comprobaste, sin datos personales.' : 'Write what you checked. Leave out personal details.'));
    main.append(article);
  }

  const copy = redaction[lang];
  const { article, body } = block('redaction', `Utilibre · 15 min · ${es ? 'En parejas' : 'In pairs'}`, copy.title);
  const links = element('p', 'guide-links');
  for (const [i, label] of copy.files.entries()) {
    links.append(link(`/examples/pdf-receipt-${lang}-${i ? 'b' : 'a'}.pdf`, label));
  }
  const route = routePath('workshops', lang) + '#redaction';
  const address = element('p', 'lesson-location', origin + route);
  const answer = element('details', 'lesson-answer');
  answer.append(element('summary', '', copy.reveal), element('p', '', copy.answer));
  body.append(address, element('p', '', copy.intro), element('p', '', copy.start), links,
    element('p', '', copy.check), answer, element('h3', '', copy.heading), steps([...copy.steps]),
    element('p', '', copy.observed), element('p', '', copy.close), link(copy.url, copy.help),
    element('p', 'lesson-notes', copy.note));
  main.append(article);
}

export function renderLearning(page: 'experiments' | 'workshops', lang: Language, t: Translate, config: PublicConfig, interactive = false) {
  const es = lang === 'es';
  const teach = page === 'workshops';
  const main = element('main', 'page-shell tool-page learning ' + page);
  main.id = 'main-content';
  main.tabIndex = -1;
  const intro = element('header', 'page-header');
  const next = teach ? 'experiments' : 'workshops';
  const links = element('div', 'guide-links');
  links.append(link(routePath(next, lang), t(`meta.${next}.title`)),
    link(routePath('guides', lang), es ? 'Todas las guías' : 'All guides'));
  intro.append(element('h1', '', t(`meta.${page}.title`)),
    element('p', 'hero-lead', teach
      ? (es ? 'Elegí una actividad para dos personas. Usen solo los ejemplos ficticios. Al imprimir, cada actividad ocupa una hoja.' : 'Choose one activity for two people. Use only the fictional examples. Each activity prints on its own sheet.')
      : (es ? '¿Qué podés comprobar por tu cuenta? Usá estos ejemplos ficticios y compará tu resultado con el nuestro. Cada prueba cubre una tarea y una versión concretas.' : 'What can you check for yourself? Try these fictional examples and compare your results with ours. Each test covers one task on a specific build.')), links);
  if (teach && interactive) {
    const print = actionButton(es ? 'Imprimir actividades' : 'Print activities');
    print.addEventListener('click', () => window.print());
    intro.append(print);
  }
  main.append(intro);
  if (teach) workshops(main, lang, config.publicPortalOrigin);
  else experiments(main, lang);
  return main;
}
