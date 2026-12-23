// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { discoverEntries, entryLaunch, immediatelyUsable, normalizeCatalogSearch } from '../catalog/discovery';
import { localizedServiceUrl } from '../catalog/locale-links';
import type { PublicConfig } from '../config';
import { translate, type Language } from '../i18n';
import { append, element } from '../utilities/dom';
import { privacyLabels } from './privacy-labels';

/** Offer direct actions only for currently enabled tasks that work without sign-in. */
export function findTasks(config: PublicConfig, language: Language, query: string) {
  const keyword = normalizeCatalogSearch(query, language);
  const operations = [
    [/\b(ocr|scan|escaneo|escanear|reconocer)\b/, 'ocr-pdf.html'],
    [/\b(compress|comprimir|reducir|reduce)\b/, 'compress-pdf.html'],
    [/\b(merge|unir|juntar|combine)\b/, 'merge-pdf.html'],
    [/\b(split|dividir)\b/, 'split-pdf.html'],
  ] as const;
  const choices = operations.filter(([test]) => test.test(keyword));
  const entries = discoverEntries(config, language, { query });
  return entries.filter(entry => immediatelyUsable(entry, config)).flatMap(entry => {
    const launch = entryLaunch(entry, language, config);
    if (!launch) return [];
    const steps = entry.id === 'bentopdf' ? entry.quickLinks?.filter(link => !choices.length || choices.some(([, path]) => link.path === path)) : [];
    if (steps?.length) return steps.map(step => ({
      entry, title: step.label[language], href: localizedServiceUrl(entry.id, launch.href, language, step.path),
    }));
    return [{ entry, title: entry.name[language], href: launch.href }];
  }).slice(0, 8);
}

export function installTaskFinder(config: PublicConfig) {
  const dialog = element('dialog', 'task-finder');
  if (typeof dialog.showModal !== 'function') return;
  const header = element('div', 'task-finder-header');
  const label = element('label');
  label.htmlFor = 'task-input';
  label.id = 'task-label';
  dialog.setAttribute('aria-labelledby', label.id);
  const close = element('button', '', 'Esc');
  close.type = 'button';
  close.onclick = () => dialog.close();
  append(header, label, close);
  const input = element('input');
  input.id = label.htmlFor;
  input.type = 'search';
  input.autocomplete = 'off';
  input.maxLength = 100;
  input.spellcheck = false;
  const status = element('p');
  status.role = 'status';
  const results = element('ul');
  const shortcut = element('label', 'task-shortcut-option');
  const slash = element('input');
  slash.type = 'checkbox';
  slash.id = 'task-slash';
  shortcut.htmlFor = slash.id;
  slash.checked = true;
  const shortcutLabel = element('span');
  append(shortcut, slash, shortcutLabel);
  append(dialog, header, input, status, results, shortcut);
  document.body.append(dialog);

  let language: Language = 'en';
  function refresh() {
    const es = language === 'es';
    const tasks = findTasks(config, language, input.value.trim());
    results.replaceChildren();
    for (const { entry, title, href } of tasks) {
      const row = element('li');
      const action = element('a');
      action.href = href;
      action.rel = 'noopener noreferrer';
      action.target = '_blank';
      const text = element('span');
      append(text, element('strong', '', title), element('small', '', entry.upstreamProject));
      append(action, text, privacyLabels(entry.labels, key => translate(language, key)));
      if (entry.limitation) action.append(element('small', 'task-caution', entry.limitation[language]));
      action.addEventListener('click', () => dialog.close());
      row.append(action);
      results.append(row);
    }
    status.textContent = tasks.length
      ? (es ? 'Sin cuenta · ↑ ↓ para elegir · Intro abre otra pestaña' : 'No account · ↑ ↓ to choose · Enter opens a new tab')
      : (es ? 'Sin coincidencias. Probá otra tarea o buscá en el catálogo completo.' : 'No matches. Try another task or search the full catalog.');
  }
  function show() {
    language = document.documentElement.lang === 'es' ? 'es' : 'en';
    const es = language === 'es';
    label.textContent = es ? '¿Qué querés hacer?' : 'What do you need to do?';
    close.setAttribute('aria-label', es ? 'Cerrar' : 'Close');
    input.placeholder = es ? 'Unir PDF, dividir cuenta, QR…' : 'Merge PDF, split bill, QR…';
    shortcutLabel.textContent = es ? 'Abrir con / en esta pestaña' : 'Open with / in this tab';
    input.value = '';
    refresh();
    dialog.showModal();
    input.focus();
  }
  dialog.addEventListener('close', () => { input.value = ''; results.replaceChildren(); });
  input.addEventListener('input', refresh);
  dialog.addEventListener('keydown', event => {
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.target !== input && !results.contains(event.target as Node)) return;
    const links = Array.from(results.querySelectorAll('a'));
    if (!links.length) return;
    const index = links.indexOf(event.target as HTMLAnchorElement);
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      const first = links[0]!;
      if (links.length > 1 || first.querySelector('.task-caution')) first.focus();
      else first.click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = index + (event.key === 'ArrowDown' ? 1 : -1);
      (next < -1 ? links.at(-1) : links[next] ?? input)?.focus();
    }
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('.open-task-finder')) show();
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey || document.querySelector('dialog[open]')) return;
    if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select, [role="textbox"]'))) return;
    const modified = event.metaKey || event.ctrlKey;
    if (modified ? event.key.toLowerCase() !== 'k' : event.key !== '/' || !slash.checked) return;
    event.preventDefault();
    show();
  });
}
