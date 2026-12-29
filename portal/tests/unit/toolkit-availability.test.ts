// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, it, vi } from 'vitest';
import { catalogEntry } from '../../src/catalog/catalog';
import { retiredAccounts } from '../../src/catalog/existing-sign-in';
import { accountRecoveryText } from '../../src/catalog/guidance';
import { loadPublicConfig } from '../../src/config';
import { renderMyUtilibre } from '../../src/pages/my-utilibre';
import { emptyToolkit, pinToStartingCollection, toolkitKey } from '../../src/utilities/toolkits';
import { portalDom } from './portal-dom';

it('refuses fresh pins for withdrawn or unknown tools before touching preferences', () => {
  const storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
  for (const id of [...retiredAccounts.keys(), 'unknown-example', 'uptime-kuma']) {
    expect(pinToStartingCollection(storage, 'en', id).status, id).toBe('unavailable');
  }
  expect(storage.getItem).not.toHaveBeenCalled();
  expect(storage.setItem).not.toHaveBeenCalled();
});

it.each(['es', 'en'] as const)('offers retained tools and preserves withdrawn pins for recovery in %s', async lang => {
  const fixture = {
    publicPortalOrigin: 'https://portal.example', projectName: 'Utilibre', enabledServices: [], listedServices: [],
  };
  const { document, values } = portalDom(fixture, lang === 'es' ? '/es/mi-utilibre' : '/en/my-utilibre');
  const config = await loadPublicConfig();
  const main = renderMyUtilibre(lang, config, true);
  const picker = main.querySelector<HTMLSelectElement>('#toolkit-add')!;
  const choices = [...picker.querySelectorAll('option')].map(option => option.value);
  for (const id of retiredAccounts.keys()) expect(choices, id).not.toContain(id);
  expect(choices).toEqual(expect.arrayContaining(['bentopdf', 'actual', 'rallly', 'wishlist', 'vikunja', 'freshrss']));

  // Simulate an out-of-date picker that still has an option for Grist.
  const stale = document.createElement('option');
  stale.value = 'grist';
  picker.append(stale);
  picker.value = stale.value;
  expect(picker.value).toBe('grist');
  main.querySelector<HTMLButtonElement>('.toolkit-add button')!.click();
  expect(picker.querySelector('option[value="grist"]')).toBeNull();
  expect(main.textContent).toContain(lang === 'es' ? 'Elegí otra herramienta' : 'Choose a different tool');
  expect(values.has(toolkitKey)).toBe(false);

  const saved = emptyToolkit(lang);
  saved.collections[0]!.tools = [...retiredAccounts.keys()];
  const raw = JSON.stringify(saved);
  values.set(toolkitKey, raw);
  const reopened = renderMyUtilibre(lang, config, true);
  for (const id of retiredAccounts.keys()) {
    const row = reopened.querySelector(`[data-tool-id="${id}"]`)!;
    expect(row.textContent, id).toContain(accountRecoveryText(catalogEntry(id)!, lang));
    expect(row.querySelector('a, .task-caution')).toBeNull();
    expect(row.querySelector('button:not([data-direction])')).not.toBeNull();
  }
  expect(values.get(toolkitKey)).toBe(raw);
});
