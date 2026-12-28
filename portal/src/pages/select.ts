import { translate, type Language } from '../i18n';
import { element } from '../utilities/dom';
import { categories, checks, published, reviewStatus, type Check, type PublishedReview, type WebAddress } from './select-reviews';

function externalLink(url: WebAddress, text: string) {
  const link = element('a', '', text);
  link.href = url;
  link.rel = 'noreferrer noopener';
  return link;
}

function renderReview(review: PublishedReview, lang: Language) {
  const es = lang === 'es';
  const article = element('article', 'select-review');
  const date = element('time', '', review.checked);
  date.dateTime = review.checked;
  const byline = element('p', 'select-kicker', es ? 'Revisión ' : 'Reviewed ');
  byline.append(date);
  article.append(byline, element('h3', '', review.name), element('strong', '', review.task[lang]),
    element('p', '', review.verdict[lang]), element('p', '', review.dataFlow[lang]), element('p', '', review.limits[lang]));
  const details = element('details');
  const list = element('ol');
  for (const key of checks) {
    const item = element('li');
    item.append(element('strong', '', criteria[lang][key][0] + '. '), review.evidence[key][lang]);
    list.append(item);
  }
  details.append(element('summary', '', es ? 'Qué comprobamos' : 'What we checked'), list);
  article.append(details, externalLink(review.url, (es ? 'Visitar ' : 'Visit ') + review.name), ' · ',
    externalLink(review.privacy, es ? 'Privacidad' : 'Privacy'), ' · ',
    externalLink(review.source, (es ? 'Código fuente · ' : 'Source · ') + review.license));
  return article;
}

function reviewSections(lang: Language, reviews: readonly PublishedReview[], now: number) {
  const sections: HTMLElement[] = [];
  const current = reviews.filter(review => {
    const status = reviewStatus(review, now);
    return status === 'current' || status === 'due';
  });
  for (const [id, names] of Object.entries(categories)) {
    const entries = current.filter(review => review.category === id);
    if (!entries.length) continue;
    const section = element('section', 'select-category');
    section.append(element('h2', '', names[lang === 'es' ? 1 : 0]), ...entries.map(entry => renderReview(entry, lang)));
    sections.push(section);
  }
  return sections;
}

function bookmark(es: boolean) {
  const figure = element('figure', 'select-mark');
  const ns = 'http://www.w3.org/2000/svg';
  const drawing = document.createElementNS(ns, 'svg');
  drawing.setAttribute('viewBox', '0 0 300 178');
  drawing.setAttribute('aria-hidden', 'true');
  drawing.setAttribute('fill', 'none');
  drawing.setAttribute('stroke', 'currentColor');
  drawing.setAttribute('stroke-width', '2');
  drawing.setAttribute('stroke-linejoin', 'round');
  drawing.setAttribute('stroke-linecap', 'round');
  function line(d: string, fill = 'none') {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    drawing.append(path);
  }
  // An old-fashioned stack of browser tabs with one paper bookmark.
  line('M39 59 206 9l34 110-166 50Z M46 79 212 29', 'var(--paper-deep)');
  line('M52 39 230 13l17 121-178 26Z M55 60 233 34', 'var(--paper-pale)');
  line('M64 34H251V157H64Z', 'var(--paper-pale)');
  line('M64 56H251M75 45h1m8 0h1m8 0h1M107 45H188M239 42l-6 6m0-6 6 6');
  line('M162 106a38 38 0 1 1-76 0 38 38 0 1 1 76 0 M86 106h76M124 68v76');
  line('M124 68C99 79 99 133 124 144C149 133 149 79 124 68 M93 84Q124 99 155 84 M93 128Q124 113 155 128');
  line('M177 100h54m-54 11h37m-37 11h45m-45 11h25');
  line('M202 33h23v55l-11.5-11L202 88Z', 'var(--brand-coral)');
  line('M259 24l9-10m-3 20 15-3M29 115l-11 5m18 3-6 11');
  figure.append(drawing, element('figcaption', '', es
    ? 'Un marcador es una pestaña que por fin te animaste a cerrar.'
    : 'A bookmark is a tab you finally agreed to close.'));
  return figure;
}

const criteria: Record<Language, Record<Check, [string, string]>> = {
  en: {
    free: ['Free from start to finish', 'We complete a real task and open the result. A free preview with a paid download fails. So do trial periods and watermarks you have to pay to remove.'],
    ads: ['No ads or affiliate tricks', 'We check the whole path for ads, sponsored results, disguised promotions, referral codes and misleading download buttons.'],
    analytics: ['No visitor analytics', 'Even cookieless analytics rule a site out. We compare browser requests with the source, privacy policy and available information about server-side measurement. A browser trace alone can’t settle this. Blocking abuse, keeping a security log and counting visits serve different purposes. If the policy is silent, the question stays open.'],
    tracking: ['No tracking or fingerprinting', 'We compare a fresh visit with a return visit. We check cookies, browser storage and identifiers for signs that the site or a provider follows people across visits or sites.'],
    account: ['No account required', 'We start in a clean browser and finish without signing up, using a social login or handing over an email address.'],
    source: ['Open, auditable source', 'We check the license, read the code behind the task and look for differences between the public source and the running site.'],
    connections: ['Only necessary connections', 'We check what leaves the browser, when, why and who receives it. An online map may need to fetch tiles. Sending a private GPS track is a separate question.'],
    accuracy: ['Exceptional results', 'We compare strong alternatives using the same sample, check the output independently and test a difficult case where a plausible answer could be wrong.'],
    accessibility: ['Easy to use and accessible', 'We test the task with a keyboard, assistive technology, zoom and a small screen. We check language support and whether people can recover from a mistake.'],
    upkeep: ['Clear policies and active upkeep', 'We compare disclosures about storage and deletion with what we can verify. We check maintenance, repeat the task in another browser on another day and test offline use.'],
  },
  es: {
    free: ['Gratis de principio a fin', 'Hacemos una tarea y abrimos el resultado. Si solo la vista previa es gratis, el sitio queda fuera. También descartamos los períodos de prueba y las marcas de agua que se quitan pagando.'],
    ads: ['Sin anuncios ni enlaces de afiliados', 'Revisamos todo el recorrido en busca de publicidad, resultados patrocinados, promociones disfrazadas y botones de descarga engañosos.'],
    analytics: ['Sin analítica de visitas', 'Incluso la analítica sin cookies deja fuera a un sitio. Contrastamos las solicitudes del navegador con el código, la política de privacidad y lo que se conoce sobre la medición en el servidor. Lo que ves en el navegador no basta. Frenar abusos, llevar un registro de seguridad y contar visitas tienen fines distintos. Si la política no lo aclara, la pregunta queda abierta.'],
    tracking: ['Sin rastreo ni huellas digitales', 'Comparamos una primera visita con otra posterior. Revisamos cookies, almacenamiento e identificadores para detectar si el sitio o sus proveedores siguen a las personas entre visitas o sitios.'],
    account: ['Sin cuenta obligatoria', 'Empezamos con un navegador sin datos previos y terminamos sin registrarnos, iniciar sesión con otra cuenta ni dar un correo electrónico.'],
    source: ['Software libre con código verificable', 'Comprobamos la licencia, leemos el código de la función que probamos y buscamos diferencias entre el código público y el sitio en funcionamiento.'],
    connections: ['Solo conexiones necesarias', 'Revisamos qué sale del navegador, cuándo, para qué y quién lo recibe. Un mapa puede necesitar descargar imágenes del terreno. Eso no justifica enviar tu ruta GPS.'],
    accuracy: ['Resultados excepcionales', 'Comparamos las mejores alternativas con la misma muestra, verificamos el resultado por otros medios y probamos un caso difícil en el que un error podría pasar inadvertido.'],
    accessibility: ['Facilidad de uso y accesibilidad', 'Probamos la tarea con teclado, tecnología de asistencia, ampliación de pantalla y en un teléfono. Revisamos los idiomas disponibles y si es fácil corregir un error.'],
    upkeep: ['Políticas claras y mantenimiento activo', 'Contrastamos lo que el sitio dice que guarda y borra con lo que podemos comprobar. Revisamos el mantenimiento, repetimos la tarea otro día en otro navegador y probamos el uso sin conexión.'],
  },
};

function methodology(lang: Language) {
  const section = element('section', 'select-method');
  section.append(element('h2', '', lang === 'es' ? 'Las diez pruebas' : 'The ten checks'));
  for (const [index, key] of checks.entries()) {
    const [question, answer] = criteria[lang][key];
    const details = element('details');
    const summary = element('summary');
    const number = element('span', 'select-kicker', String(index + 1).padStart(2, '0'));
    number.setAttribute('aria-hidden', 'true');
    summary.append(number, question);
    details.append(summary, element('p', '', answer));
    section.append(details);
  }
  return section;
}

function purpose(es: boolean, empty: boolean) {
  const section = element('section', 'select-purpose');
  const title = empty
    ? (es ? '¿De qué sirve todo esto si la lista queda vacía?' : 'Why do this if the list stays empty?')
    : (es ? '¿Para qué sirve una reseña?' : 'What makes a review useful?');
  section.append(element('h2', '', title),
    element('p', '', es
      ? 'Un sitio puede procesar el documento en tu dispositivo y aun así contar tu visita. Una calculadora puede darte un resultado equivocado por redondear antes de tiempo. Cuando solo querés resolver algo, es fácil que esos detalles se te escapen.'
      : 'A website can keep your document on your device and still count your visit. A calculator can give you the wrong answer by rounding one step too soon. Both are easy to miss when you just need to get something done.'),
    element('p', '', es
      ? 'Una buena prueba te permite comprobar el resultado por tu cuenta. También puede ayudar a quien desarrolló una herramienta a reproducir un error o mostrarnos qué corregir en las nuestras. A Utilibre le aplicamos las mismas pruebas.'
      : 'A useful test gives you something you can try yourself. It can also give a developer a way to reproduce a mistake, or show us what to fix in our own tools. We apply the same checks to Utilibre.'),
    element('p', '', es
      ? 'Empezá con un documento inventado. Guardá el resultado y abrilo. Si la herramienta «gratis» te cobra por la descarga, te enterás antes de confiarle tu archivo real. Esa prueba te aclara el precio. La privacidad se comprueba aparte.'
      : 'Try a made-up document first. Save the result and open it. If the “free” tool charges for the download, you’ve found out before handing over your real file. Passing that test tells you about the price. Privacy takes a separate check.'));
  return section;
}

function contrastExample(es: boolean) {
  const example = element('aside', 'select-example');
  example.append(element('h2', '', es ? 'Cuando 4,50 no alcanza' : 'When 4.50 falls short'),
    element('p', '', es
      ? 'Probá el color #81737A con opacidad del 100 % sobre fondo blanco en una calculadora de contraste. Elegí texto de tamaño normal y fijate si cumple el nivel AA.'
      : 'Try opaque #81737A on white in a contrast calculator. Choose normal text and check the AA verdict.'),
    element('p', '', es
      ? 'El mínimo es 4,5 a 1. El contraste real es 4,499922… La calculadora puede mostrar 4,50 y decir que no cumple. Tiene razón. Para decidir, tiene que usar el valor sin redondear.'
      : 'The minimum is 4.5 to 1. The actual ratio is 4.499922… A calculator can display 4.50 and correctly say it fails. The decision must use the unrounded value.'),
    externalLink('https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
      es ? 'Criterio de contraste del W3C (en inglés)' : 'Read the W3C contrast guidance'));
  return example;
}

function standard(es: boolean) {
  const section = element('section', 'select-standard');
  section.append(element('h2', '', es ? 'Cómo elegimos' : 'How we choose'),
    element('p', '', es
      ? 'Solo recomendamos software libre que te permita terminar la tarea gratis y sin cuenta. No aceptamos anuncios, analítica de visitas ni rastreo.'
      : 'We only recommend free software that lets you finish the task at no charge and without an account. We rule out ads, visitor analytics and tracking.'),
    element('p', '', es
      ? 'Revisamos una tarea concreta en un sitio y dejamos constancia de la fecha. Cada una de las diez pruebas vale diez puntos. Para entrar hacen falta los cien. Si el sitio falla una prueba, queda fuera. Si nos falta información para comprobar algo, la decisión queda pendiente.'
      : 'We review one task on one website at a time and date each review. Each of the ten checks is worth ten points. A site needs all 100 to qualify. If a check fails, we leave it out. If we can’t verify something, we leave the decision open.'),
    element('p', 'select-question', es
      ? 'Si mañana desapareciera este sitio, ¿qué extrañaríamos?'
      : 'If this site disappeared tomorrow, what would we miss?'),
    element('p', '', es
      ? 'Necesitamos una razón concreta para elegirlo frente a una buena alternativa. Cada reseña explica qué probamos, adónde van tus datos, quién los recibe y qué limitaciones encontramos. La retiramos al cabo de 90 días si no volvemos a revisarla.'
      : 'We need a specific reason to choose it over a good alternative. Each review explains what we tested, where your data goes, who receives it and where the tool falls short. We remove a review after 90 days unless we check again.'));
  return section;
}

export function renderSelect(lang: Language, reviews = published, now = Date.now()) {
  const es = lang === 'es';
  const main = element('main', 'page-shell select-page');
  main.id = 'main-content';
  main.tabIndex = -1;
  const header = element('header', 'select-heading');
  const intro = element('div');
  intro.append(element('h1', '', translate(lang, 'meta.select.title')),
    element('p', 'select-intro', es
      ? 'Necesitás que un PDF pese menos para mandarlo por correo. ¿Tendrías que leer el código de un sitio para saber si recibe una copia de tu documento?'
      : 'You need to make a PDF small enough to email. Should you have to read a website’s source code to find out whether it gets a copy of your document?'),
    element('p', '', es
      ? 'Una sola revisión bien hecha puede ahorrarles ese trabajo a muchas personas. Probamos sitios independientes y te mostramos lo que encontramos para que decidás por tu cuenta. Nadie puede pagar para aparecer acá.'
      : 'One careful review can save many people that work. We test independent websites and show you what we found so you can decide for yourself. Nobody can pay to be included.'));
  const sections = reviewSections(lang, reviews, now);
  const empty = sections.length === 0;
  if (empty) {
    const status = element('p', 'select-status');
    status.append(element('strong', '', es ? 'Por ahora no tenemos recomendaciones.' : 'We have no current recommendations.'),
      es ? ' Preferimos dejar la lista vacía antes que recomendar algo que no pudimos comprobar.'
        : ' We’d rather leave the list empty than recommend something we can’t verify.');
    intro.append(status);
  }
  header.append(intro, bookmark(es));
  const examples = element('div', 'select-editorial');
  examples.append(purpose(es, empty), contrastExample(es));
  const editorial = element('div', 'select-editorial');
  editorial.append(standard(es), methodology(lang));
  main.append(header, ...sections, examples, editorial);
  return main;
}
