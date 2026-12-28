import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSelect } from '../../src/pages/select';
import { checks, reviewStatus, type PublishedReview } from '../../src/pages/select-reviews';
import { renderPage } from '../../src/pages/pages';
import { translate } from '../../src/i18n';
import { parseRoute, translatedPath } from '../../src/routes';
import type { PublicConfig } from '../../src/config';

const checked = '2026-10-01';
const today = Date.parse(checked);
const fixture: PublishedReview = {
  checked, category: 'maps', privacy: 'https://map.example/policy', name: 'Fictional map', url: 'https://map.example/',
  source: 'https://map.example/source', license: 'MIT',
  evidence: Object.fromEntries(checks.map(key => [key, { en: 'Result for ' + key, es: 'Resultado de ' + key }])) as PublishedReview['evidence'],
  task: { en: 'Print a map', es: 'Imprimir un mapa' },
  verdict: { en: 'Correct scale.', es: 'Escala correcta.' },
  dataFlow: { en: 'Local route.', es: 'Ruta local.' },
  limits: { en: 'A4 only.', es: 'Solo A4.' },
};

describe('Select editorial preview', () => {
  beforeEach(() => {
    vi.stubGlobal('document', parseHTML('<html><body></body></html>').document);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('switches languages without introducing a category for an empty edition', async () => {
    for (const language of ['en', 'es'] as const) {
      const es = language === 'es';
      const route = parseRoute(es ? '/es/seleccion' : '/en/select')!;
      expect(route.page).toBe('select');
      expect(translatedPath(route, es ? 'en' : 'es')).toBe(es ? '/en/select' : '/es/seleccion');
      const main = await renderPage(route, {} as PublicConfig, key => translate(language, key));
      expect(main.id).toBe('main-content');
      expect(main.querySelector('h1')?.textContent).toBe(translate(language, 'meta.select.title'));
      expect(main.querySelectorAll('details')).toHaveLength(10);
      expect(main.querySelector('.select-status')).toBeTruthy();
      expect(main.querySelector('article, .select-category')).toBeNull();
      expect(main.querySelectorAll('a[href^="https://www.w3.org/"]')).toHaveLength(1);
    }
  });

  it('only shows categories with a current review and removes the last one at expiry', () => {
    const reviews: PublishedReview[] = [
      fixture, { ...fixture, category: 'maths', checked: '2026-01-01' },
      { ...fixture, category: 'science', checked: 'pending' },
      { ...fixture, category: 'art', checked: '2027-01-01' },
    ];
    const expiry = today + 90 * 86_400_000;
    const en = renderSelect('en', reviews, expiry - 1);
    expect(en.querySelectorAll('.select-category')).toHaveLength(1);
    expect(en.querySelector('.select-category h2')?.textContent).toBe('Maps and geography');
    expect(en.querySelector('article strong')?.textContent).toBe(fixture.task.en);
    expect(en.querySelector('.select-status')).toBeNull();
    expect(renderSelect('es', reviews, expiry).querySelector('.select-category')).toBeNull();
    expect(renderSelect('es', [], today).querySelector('.select-status')).toBeTruthy();
  });

  it('withholds the whole review when any one check lacks evidence in either language', () => {
    expect(checks).toHaveLength(10);
    for (const key of checks) for (const lang of ['en', 'es'] as const) {
      const partial = structuredClone(fixture);
      partial.evidence[key][lang] = ' ';
      expect(reviewStatus(partial, today)).toBe('incomplete');
      expect(renderSelect('en', [partial], today).querySelector('article')).toBeNull();
    }
    expect(reviewStatus({ ...fixture, checked: '2026-02-31' }, today)).toBe('invalid');
    expect(reviewStatus({ ...fixture, license: ' ' }, today)).toBe('incomplete');
    expect(reviewStatus({ ...fixture, source: 'https://' }, today)).toBe('invalid');
    expect(reviewStatus({ ...fixture, privacy: 'https://private@map.example/' }, today)).toBe('invalid');
    expect(reviewStatus(fixture, today)).toBe('current');
    expect(reviewStatus(fixture, today + 76 * 86_400_000)).toBe('due');
  });

  it('groups reviews and names the date, evidence, disclosures and license without referrers', () => {
    const es = renderSelect('es', [fixture, { ...fixture, name: 'Another fictional map' }], today);
    expect(es.querySelectorAll('.select-category')).toHaveLength(1);
    expect(es.querySelector('.select-category h2')?.textContent).toBe('Mapas y geografía');
    const card = es.querySelectorAll('article')[1]!;
    expect(card.querySelector('time')?.textContent).toBe(checked);
    expect(card.querySelectorAll('li')).toHaveLength(10);
    expect(card.textContent).toContain(fixture.evidence.accuracy.es);
    expect([...card.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual([fixture.url, fixture.privacy, fixture.source]);
    expect(card.querySelectorAll('a[rel~="noreferrer"]')).toHaveLength(3);
  });

  it('uses the visible categories for the whole edition, including the last day', () => {
    const day = 86_400_000;
    const last = today + 90 * day;
    const other = { ...fixture, category: 'art' as const, name: 'Fictional studio' };
    const future = { ...fixture, checked: '2027-01-01' };
    const missing = { ...fixture, task: { ...fixture.task, es: ' ' } };
    expect(reviewStatus(fixture, today + 76 * day - 1)).toBe('current');
    expect(reviewStatus(fixture, last - 1)).toBe('due');
    expect(reviewStatus(fixture, last)).toBe('expired');
    for (const language of ['en', 'es'] as const) {
      const es = language === 'es';
      const empty = es ? '¿De qué sirve todo esto si la lista queda vacía?' : 'Why do this if the list stays empty?';
      const active = es ? '¿Para qué sirve una reseña?' : 'What makes a review useful?';
      for (const entries of [[], [future], [missing], [fixture, other], [fixture, missing, future]]) {
        const page = renderSelect(language, entries, last);
        expect(page.querySelectorAll('.select-status')).toHaveLength(1);
        expect(page.querySelector('.select-purpose h2')?.textContent).toBe(empty);
        expect(page.querySelector('article, .select-category')).toBeNull();
      }
      for (const entries of [[fixture], [fixture, other]]) {
        const page = renderSelect(language, [...entries, future, missing], last - 1);
        expect(page.querySelector('.select-status')).toBeNull();
        expect(page.textContent).not.toContain(empty);
        expect(page.textContent).not.toContain(es ? 'lista vacía' : 'list empty');
        expect(page.querySelector('.select-purpose h2')?.textContent).toBe(active);
        expect(page.querySelectorAll('.select-category')).toHaveLength(entries.length);
        expect(page.querySelector('section')?.className).toBe('select-category');
        expect(page.querySelectorAll('.select-method details')).toHaveLength(10);
        expect(page.querySelectorAll('article details')).toHaveLength(entries.length);
        expect(page.querySelector('.select-purpose')?.textContent).toContain(es ? 'documento inventado' : 'made-up document');
      }
    }
  });

  it('compares the contrast threshold before rounding, in both languages', () => {
    const [r, g, b] = [0x81, 0x73, 0x7a].map(value => ((value / 255 + 0.055) / 1.055) ** 2.4);
    const ratio = 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
    expect(ratio).toBeLessThan(4.5);
    expect(ratio.toFixed(2)).toBe('4.50');
    for (const lang of ['en', 'es'] as const) {
      const example = renderSelect(lang, [], today).querySelector('.select-example')!;
      const local = (value: string) => lang === 'es' ? value.replace('.', ',') : value;
      expect(example.textContent).toContain(local(String(ratio).slice(0, 8)) + '…');
      expect(example.textContent).toContain(local(ratio.toFixed(2)));
      expect(example.textContent).toContain('#81737A');
      expect(example.querySelectorAll('a')).toHaveLength(1);
      const link = example.querySelector('a')!;
      expect(link.getAttribute('href')).toBe('https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html');
      for (const rel of ['noopener', 'noreferrer']) expect(link.getAttribute('rel')?.split(' ')).toContain(rel);
    }
  });
});
