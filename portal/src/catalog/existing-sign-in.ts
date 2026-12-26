// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { LocalizedText } from './catalog.ts';

// Retain recovery guidance even when an old tab still has a launch URL.
export const retiredAccounts = new Map<string, LocalizedText>([
  ['grist', {
    en: 'Keep any native .grist exports you already downloaded.',
    es: 'Conservá los archivos .grist que ya descargaste.',
  }],
  ['donetick', {
    en: 'Keep saved schedules and attachments. Circle codes no longer work here.',
    es: 'Conservá los horarios y adjuntos que guardaste. Los códigos de círculo ya no funcionan aquí.',
  }],
  ['kitchenowl', {
    en: 'Keep your existing household export. Disconnect this server in the app.',
    es: 'Conservá la exportación de tu hogar y desconectá este servidor en la aplicación.',
  }],
  ['wakapi', {
    en: 'Remove this server and its API key from each editor to stop connection attempts.',
    es: 'Quitá este servidor y su clave de API de cada editor para evitar nuevos intentos de conexión.',
  }],
  ['opengist', {
    en: 'Keep your cloned repositories and exported ZIPs. Remove the old Git remote.',
    es: 'Conservá los repositorios clonados y los ZIP que exportaste. Quitá el remoto anterior de Git.',
  }],
  ['linkding', {
    en: 'Keep your exported bookmarks. Disconnect the browser extension from this server.',
    es: 'Conservá los marcadores que exportaste. Desconectá la extensión del navegador de este servidor.',
  }],
  ['bytestash', {
    en: 'Keep your exported snippets. Shared links no longer open here.',
    es: 'Conservá los fragmentos de código que exportaste. Los enlaces compartidos ya no se abren acá.',
  }],
  ['penpot', {
    en: 'Keep your exported designs and linked assets. Prototype links no longer open here.',
    es: 'Conservá los diseños que exportaste y los recursos vinculados. Los enlaces a prototipos ya no se abren acá.',
  }],
  ['reactive-resume', {
    en: 'Keep your PDF and JSON copies. Replace published résumé links. You can still create a résumé in OpenResume.',
    es: 'Conservá tus copias en PDF y JSON. Reemplazá los enlaces al currículum publicado. Podés seguir creando tu currículum en OpenResume.',
  }],
  ['projects', {
    en: 'Keep your exported boards and attachments. Replace links to public boards.',
    es: 'Conservá los tableros que exportaste y sus adjuntos. Reemplazá los enlaces a tableros públicos.',
  }],
  ['trip', {
    en: 'Keep your trip exports and travel documents separately. Shared itineraries no longer open here.',
    es: 'Conservá las exportaciones de viajes y guardá los documentos por separado. Los itinerarios compartidos ya no se abren acá.',
  }],
  ['candlr', {
    en: 'Remove the old calendar subscription. Check that you saved your dates elsewhere.',
    es: 'Quitá la suscripción al calendario anterior. Comprobá que guardaste tus fechas en otro lugar.',
  }],
]);
