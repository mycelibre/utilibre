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
    analytics: ['No visitor analytics', 'Even cookieless analytics rule a site out. We compare browser requests with the source, privacy policy and available information about server-side measurement.'],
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
    analytics: ['Sin analítica de visitas', 'Incluso la analítica sin cookies deja fuera a un sitio. Contrastamos las solicitudes del navegador con el código, la política de privacidad y lo que se conoce sobre la medición en el servidor.'],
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

function standard(es: boolean) {
  const section = element('section', 'select-standard');
  section.append(element('h2', '', es ? 'Cómo elegimos' : 'How we choose'),
    element('p', '', es
      ? 'Cada prueba vale diez puntos. Para entrar hacen falta los cien. Si algo queda sin comprobar, esperamos. Y aun con cien puntos nos hacemos una última pregunta.'
      : 'Ten checks, ten points each. Only 100 out of 100 qualifies. If we can’t verify something, we wait. Even with a perfect score, there’s one last question.'),
    element('p', 'select-question', es
      ? 'Si mañana desapareciera este sitio, ¿qué extrañaríamos?'
      : 'If this site disappeared tomorrow, what would we miss?'),
    element('p', '', es
      ? 'Cada reseña explica qué probamos, qué datos salen de tu navegador, quién los recibe y qué límites encontramos. Lleva fecha y se retira si pasan 90 días sin otra revisión.'
      : 'Each review explains what we tested, what leaves your browser, who receives it and where the tool falls short. Reviews are dated and come down after 90 days unless we check again.'));
  const example = element('aside', 'select-example');
  example.append(element('h3', '', es ? 'Cuando 4,50 no alcanza' : 'When 4.50 falls short'),
    element('p', '', es
      ? 'El nivel AA exige un contraste mínimo de 4,5 a 1 para texto de tamaño normal. El color #81737A sobre blanco da 4,499922… Una calculadora puede mostrar 4,50, pero si aprueba esa combinación, no pasa nuestra prueba.'
      : 'WCAG Level AA requires a contrast ratio of at least 4.5 to 1 for normal text. For #81737A on white, the ratio is 4.499922… A calculator can display 4.50. If it approves that combination, it fails our test.'),
    externalLink('https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
      es ? 'Criterio de contraste del W3C (en inglés)' : 'Read the W3C contrast guidance'));
  section.append(example);
  return section;
}

export function renderSelect(lang: Language, reviews = published, now = Date.now()) {
  const es = lang === 'es';
  const main = element('main', 'page-shell select-page');
  main.id = 'main-content';
  main.tabIndex = -1;
  const header = element('header', 'select-heading');
  const intro = element('div');
  intro.append(element('p', 'select-kicker', es ? 'Lo mejor de la web independiente' : 'The independent web, at its best'),
    element('h1', '', translate(lang, 'meta.select.title')),
    element('p', 'select-intro', es
      ? 'Buscamos herramientas excepcionales que respeten tu privacidad, tu tiempo y tu libertad. Solo elegimos software libre que podés usar gratis y sin rastreo. Nadie puede pagar para aparecer acá.'
      : 'We look for exceptional tools that respect your privacy, your time and your freedom. Every pick must be open source and work without fees, ads or tracking. Nobody can buy a spot.'));
  const sections = reviewSections(lang, reviews, now);
  if (!sections.length) intro.append(element('p', 'select-status', es
    ? 'Todavía no hay reseñas publicadas.' : 'No reviews published yet.'));
  header.append(intro, bookmark(es));
  const editorial = element('div', 'select-editorial');
  editorial.append(standard(es), methodology(lang));
  main.append(header, ...sections, editorial);
  return main;
}
