// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from 'vitest';
import { catalogEntry } from '../../src/catalog/catalog';
import { verificationText } from '../../src/catalog/guidance';
import { practicalGuides } from '../../src/pages/practical-guide-data';

const service = catalogEntry('vikunja')!;
const guide = practicalGuides.find(item => item.id === service.id)!;

test('task guidance identifies the reviewed local build', () => {
  expect(service.installedVersion).toBe('2.7.0');
  expect(service.modified).toBe(true);
});

for (const lang of ['en', 'es'] as const) {
  const es = lang === 'es';
  test(lang + ' distinguishes retention from being able to undo a deletion', () => {
    const retention = service.retention[lang];
    expect(retention).toContain(es ? '30 días' : '30 days');
    expect(retention).toContain(es ? 'tratá el borrado como definitivo' : 'treat deletion as permanent');
    expect(retention).toContain(es ? 'Revocá los enlaces' : 'Revoke sharing links');
    expect(retention).not.toMatch(/go to Trash|van a la Papelera|podés restaurar|you can restore/i);
  });
  test(lang + ' verifies imported work without instructing the reader to delete either copy', () => {
    const steps = guide.copy[lang].steps.join(' ');
    expect(steps).toContain(es ? 'abrí su adjunto' : 'reopen its attachment');
    expect(steps).toContain(es ? 'Conservá los originales' : 'Keep the originals');
    expect(steps).not.toMatch(/\bdelete (only |the )|\bborrá |\beliminá |open Trash|abrí (la Papelera|Trash)/iu);
    expect(steps).toContain(es ? 'todos tus proyectos' : 'all your projects');
  });
  test(lang + ' describes what the current isolated recovery check actually showed', () => {
    const text = verificationText(service, lang);
    expect(text).toContain('2.7.0');
    expect(text).toContain(es ? 'adjunto' : 'attachment');
    expect(text).toContain(es ? 'no pudimos restaurar' : 'could not restore');
    expect(text).not.toContain('2.8');
  });
}
