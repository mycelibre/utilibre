// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { parseHTML } from 'linkedom';
import { afterEach, expect, it, vi } from 'vitest';
import { noticeActive, noticeEnd, noticeText } from '../../src/components/ntfy-maintenance';
import { addMaintenanceNotice } from '../../src/components/maintenance-strip';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('limits the notice to the lead time and the half-open UTC window', () => {
  expect(noticeActive(Date.parse('2026-12-21T23:59:59Z'))).toBe(false);
  expect(noticeActive(noticeEnd - 1)).toBe(true);
  expect(noticeActive(noticeEnd)).toBe(false);
});

it('uses the date at the destination, including fractional offsets', () => {
  expect(noticeText('en', true, 'Pacific/Honolulu').when).toMatch(/Dec 22.*22:00.*22:10.*your local time/);
  expect(noticeText('es', true, 'Asia/Kathmandu').when).toMatch(/23.*dic.*13:45.*13:55.*tu hora local/);
  expect(noticeText('en', true, 'Europe/Paris').when).toMatch(/09:00.*09:10/);
  expect(noticeText('es', true, 'Unknown').when).toContain('08:00–08:10 UTC');
});

it('serves UTC in HTML and expires in an already open browser', () => {
  vi.useFakeTimers();
  vi.setSystemTime(noticeEnd - 1000);
  const { document } = parseHTML('<main></main>');
  vi.stubGlobal('document', document);
  const main = document.querySelector('main')!;
  addMaintenanceNotice(main, 'es');
  expect(main.querySelector('summary')?.textContent).toContain('08:00–08:10 UTC');
  main.replaceChildren();
  vi.stubGlobal('window', globalThis);
  addMaintenanceNotice(main, 'en');
  expect(main.querySelector('summary')?.textContent).toContain('your local time');
  expect(main.textContent).not.toContain('Guatemala');
  vi.advanceTimersByTime(1000);
  expect(main.children).toHaveLength(0);
  addMaintenanceNotice(main, 'en');
  expect(main.children).toHaveLength(0);
});
