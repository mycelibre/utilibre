// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { isOfficialPortal, type PublicConfig } from './config';
import { translate, type Language } from './i18n';
import { practicalGuidePath } from './pages/guide-index';
import { feedPath, routePath } from './routes';

// Editorial records only. Dates identify the underlying public changes.
// Keep ids stable across edits, and put the most recently updated entry first.
const entries = [
  {
    id: 'cleaner-redaction', updated: '2026-12-26T23:39:21Z',
    path: (lang: Language) => routePath('experiments', lang) + '#cleaner',
    en: ['Check older link reports before sharing', 'A redacted export could retain a rejected email address, phone number or file path. Repeat the test with fictional data and check what version 1.3.2-p2 still reveals.'],
    es: ['Revisá los informes de enlaces anteriores antes de compartirlos', 'Un informe podía conservar un correo, un teléfono o una ruta de archivo rechazados. Repetí la prueba con datos ficticios y revisá qué revela todavía la versión 1.3.2-p2.'],
  },
  {
    id: 'photo-guides', updated: '2026-12-26T22:43:34Z',
    path: (lang: Language) => practicalGuidePath('photo', lang),
    en: ['What does a photo still reveal?', 'Our first two Standard.site articles are the English and Spanish versions of this guide. Find a visible name and code in the practice photo, cover them and check the exported copy.'],
    es: ['¿Qué pistas quedan en una foto?', 'Estrenamos la publicación en Standard.site con esta guía en español e inglés. Encontrá el nombre y el código en la foto de práctica, tapalos y revisá la copia.'],
  },
  {
    id: 'pdf-loopback', updated: '2026-12-23T17:19:03Z',
    path: (lang: Language) => routePath('experiments', lang) + '#pdf',
    en: ['Merging two PDFs with the internet disconnected', 'A local server supplied the application. We saved a two-page file in Chromium. See which requests we checked and why this does not establish an offline launch.'],
    es: ['Unimos dos PDF sin acceso a internet', 'Un servidor local entregó la aplicación. Guardamos dos páginas en un archivo con Chromium. Mirá qué solicitudes revisamos y por qué esto no demuestra que la aplicación pueda arrancar sin conexión.'],
  },
] as const;

function xml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function atomFeed(config: PublicConfig, lang: Language): string {
  if (!isOfficialPortal(config)) return '';
  const origin = config.publicPortalOrigin;
  const self = xml(origin + feedPath(lang));
  const articles = entries.map(entry => {
    const [title, summary] = entry[lang];
    return `  <entry>
    <id>${self}#${entry.id}</id>
    <updated>${entry.updated}</updated>
    <title>${xml(title)}</title>
    <link rel="alternate" href="${xml(origin + entry.path(lang))}"/>
    <summary>${xml(summary)}</summary>
  </entry>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${lang}">
  <id>${self}</id>
  <title>${xml(translate(lang, 'footer.atom'))}</title>
  <author><name>Utilibre</name></author>
  <updated>${entries[0].updated}</updated>
  <link rel="self" type="application/atom+xml" href="${self}"/>
  <link rel="alternate" href="${xml(origin + routePath('home', lang))}"/>
${articles.join('\n')}
</feed>
`;
}
