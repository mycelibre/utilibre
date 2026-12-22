// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, it } from 'vitest';
import { catalog } from '../../src/catalog/catalog';
import { discoverEntries, immediatelyUsable } from '../../src/catalog/discovery';
import { findTasks } from '../../src/components/task-finder';
import type { PublicConfig } from '../../src/config';

const config = {
  ...Object.fromEntries(catalog.filter(e => e.configUrlKey).map(e => [e.configUrlKey!, `https://${e.providerId}.example.test/`])),
  enabledServices: catalog.map(e => e.serviceId ?? e.id), listedServices: [],
} as unknown as PublicConfig;

it('offers only configured, public tasks and uses approved launch paths', () => {
  for (const [q, id] of [
    ['split bill', 'spliit'], ['repartir gastos', 'spliit'], ['QR wifi', 'miniqr'], ['latex', 'texlyre'],
    ['Splitwise', 'spliit'], ['Doodle', 'pollaris'], ['redact', 'autoredact'], ['HEIC to JPG', 'vert'],
  ] as const) {
    const matches = findTasks(config, 'en', q);
    expect(matches.map(m => m.entry.id), q).toContain(id);
    expect(matches.every(m => immediatelyUsable(m.entry, config))).toBe(true);
  }
  for (const [query, file] of [['unir pdf', 'merge'], ['OCR', 'ocr'], ['compress PDF', 'compress']] as const) {
    const pdf = findTasks(config, 'es', query).find(m => m.entry.id === 'bentopdf');
    expect(pdf?.href).toContain(`/${file}-pdf.html`);
  }
  expect(findTasks({ ...config, enabledServices: [], listedServices: ['bentopdf'] }, 'en', 'merge PDF')).toEqual([]);
  expect(findTasks(config, 'en', 'https://other.invalid/private')).toEqual([]);
});

it('keeps mixed processing out of the browser view and access restrictions in place', () => {
  const local = discoverEntries(config, 'en', { view: 'browser' });
  expect(local.some(e => e.id === 'bentopdf')).toBe(true);
  expect(local.every(e => e.labels.join() === 'local' && !e.filesUploaded && immediatelyUsable(e, config))).toBe(true);
  expect(local.some(e => e.id === 'opentimestamps')).toBe(false);
  const shared = discoverEntries(config, 'es', { view: 'share' });
  expect(shared.map(e => e.id)).toContain('spliit');
  expect(shared.every(e => immediatelyUsable(e, config))).toBe(true);
  expect(discoverEntries(config, 'en', { view: 'readers' }).map(e => e.id)).toContain('redlib');
});
