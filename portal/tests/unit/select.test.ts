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
});
