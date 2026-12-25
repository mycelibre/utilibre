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
]);
