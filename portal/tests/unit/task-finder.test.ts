// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, it, vi } from 'vitest';
import { catalog } from '../../src/catalog/catalog';
import { discoverEntries, immediatelyUsable } from '../../src/catalog/discovery';
import { findTasks, installTaskFinder } from '../../src/components/task-finder';
import type { PublicConfig } from '../../src/config';
import { portalDom, property } from './portal-dom';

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
  for (const [query, file] of [['unir pdf', 'merge'], ['OCR', 'ocr'], ['compress PDF', 'compress'], ['reduce PDF size','compress'], ['dividir pdf','split'], ['unir archivos PDF','merge']] as const) {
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

it('opens local quick actions from an editorial page, navigates results and clears the query on close', () => {
  const { document, focus, values } = portalDom({ publicPortalOrigin: 'https://portal.example' }, '/en/select');
  const dom = document.defaultView!;
  vi.stubGlobal('HTMLElement', dom.HTMLElement);
  // LinkeDOM has no native dialog lifecycle or keyboard event constructor.
  const proto = Object.getPrototypeOf(document.createElement('dialog'));
  property(proto, 'showModal', { value(this: HTMLDialogElement) { this.setAttribute('open', ''); } });
  property(proto, 'close', { value(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new dom.Event('close'));
  } });
  const key = (el: HTMLElement, name: string, modifiers: Partial<KeyboardEvent> = {}) => {
    const event = Object.assign(new dom.Event('keydown', { bubbles: true, cancelable: true }), { key: name }, modifiers);
    el.dispatchEvent(event);
    return event.defaultPrevented;
  };
  installTaskFinder(config);
  const dialog = document.querySelector('dialog')!;
  const input = dialog.querySelector<HTMLInputElement>('#task-input')!;
  const toggle = dialog.querySelector<HTMLInputElement>('#task-slash')!;
  const close = dialog.querySelector('button')!;
  const search = (value: string) => {
    input.value = value;
    input.dispatchEvent(new dom.Event('input'));
  };
  const editor = document.createElement('textarea');
  document.body.append(editor);
  expect(key(editor, '/')).toBe(false);
  expect(key(document.body, 'k')).toBe(false);
  expect(key(document.body, 'x', { ctrlKey: true })).toBe(false);
  expect(key(document.body, '/', { repeat: true })).toBe(false);
  expect(key(document.body, '/')).toBe(true);
  expect(dialog.hasAttribute('open')).toBe(true);
  expect(close.getAttribute('aria-label')).toBe('Close');
  expect(focus.mock.instances.at(-1)).toBe(input);
  expect(key(toggle, 'ArrowDown')).toBe(false);
  search('nonexistent fictional task');
  expect(dialog.querySelector('p')?.textContent).toContain('No matches');
  expect(key(input, 'Enter')).toBe(false);
  search('pdf');
  const links = [...dialog.querySelectorAll('a')];
  expect(links.length).toBeGreaterThan(1);
  expect(key(input, 'ArrowDown', { isComposing: true })).toBe(false);
  expect(key(input, 'ArrowDown')).toBe(true);
  expect(focus.mock.instances.at(-1)).toBe(links[0]);
  expect(key(links[0]!, 'ArrowUp')).toBe(true);
  expect(focus.mock.instances.at(-1)).toBe(input);
  expect(key(input, 'ArrowUp')).toBe(true);
  expect(focus.mock.instances.at(-1)).toBe(links.at(-1));
  expect(key(links.at(-1)!, 'ArrowDown')).toBe(true);
  expect(focus.mock.instances.at(-1)).toBe(input);
  expect(key(input, 'Enter')).toBe(true);
  expect(focus.mock.instances.at(-1)).toBe(links[0]);
  expect(dialog.hasAttribute('open')).toBe(true);
  links[0]!.click();
  expect(dialog.hasAttribute('open')).toBe(false);
  expect(input.value).toBe('');
  expect(dialog.querySelector('a')).toBeNull();

  document.documentElement.lang = 'es';
  toggle.checked = false;
  expect(key(document.body, '/')).toBe(false);
  expect(key(document.body, 'K', { metaKey: true })).toBe(true);
  expect(close.getAttribute('aria-label')).toBe('Cerrar');
  search('unir pdf');
  expect(dialog.querySelector('p')?.textContent).toContain('Sin cuenta');
  expect(dialog.querySelector('a')?.href).toContain('merge-pdf.html');
  search('sin coincidencia ficticia');
  expect(dialog.querySelector('p')?.textContent).toContain('Sin coincidencias');
  close.click();
  expect(input.value).toBe('');
  expect(key(document.body, 'k', { ctrlKey: true })).toBe(true);
  close.click();
  const trigger = document.createElement('button');
  trigger.className = 'open-task-finder';
  document.body.append(trigger);
  trigger.click();
  expect(dialog.hasAttribute('open')).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  expect(values.size).toBe(0);
});
