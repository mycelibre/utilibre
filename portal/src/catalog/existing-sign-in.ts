// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { LocalizedText } from './catalog.ts';

// Closing requests changes the catalogue only. Keep launch URLs and recovery available.
export const existingSignIn = new Map<string, LocalizedText>([
  ['donetick', {
    en: 'Copy the chores and schedules you need. Save attachments separately. A circle code only requests membership after sign-in.',
    es: 'Copiá las tareas y los horarios que necesitás. Guardá los adjuntos por separado. El código de un círculo sirve para pedir acceso al grupo después de iniciar sesión.',
  }],
  ['kitchenowl', {
    en: 'In Household settings, open Danger zone and choose Export. Check the saved file before deleting anything.',
    es: 'En Household settings, abrí Danger zone y elegí Export. Revisá el archivo guardado antes de borrar nada.',
  }],
  ['wakapi', {
    en: 'Keep a copy of the reports you need. To stop sending activity, disconnect each editor from Wakapi.',
    es: 'Guardá una copia de los informes que necesitás. Para dejar de enviar actividad, desconectá cada editor de Wakapi.',
  }],
]);
