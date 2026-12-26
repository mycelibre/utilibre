import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { catalog } from '../../src/catalog/catalog';
import { accessMode, accessText, accountRecoveryText } from '../../src/catalog/guidance';
import { en } from '../../src/i18n/en';
import { es } from '../../src/i18n/es';

describe('bilingual content', () => {
  it('keeps recovery advice without inviting people into retired services', () => {
    for (const id of ['donetick','kitchenowl','grist','wakapi','bytestash','candlr','linkding','opengist','penpot','projects','reactive-resume','trip']) {
      const entry = catalog.find(e => e.id === id)!;
      expect(entry.operationalStatus).toBe('unavailable');
      expect(entry.accountAccess).toBe('closed-registration');
      for (const lang of ['en', 'es'] as const) {
        expect(accessText(entry, lang)).toContain(lang === 'en' ? 'Service retired' : 'Servicio retirado');
        const recovery = accountRecoveryText(entry, lang);
        expect(recovery).toContain('admin@utilibre.org');
        expect(recovery).not.toMatch(/Sign in|Ingresá/);
        if (id === 'wakapi') expect(recovery).toContain('editor');
      }
    }
    const poll = catalog.find(e => e.id === 'rallly')!;
    expect(accessText(poll, 'en')).toContain('Vote: no account');
    expect(accessText(poll, 'es')).toContain('Votar: sin cuenta');
    expect(accessMode(catalog.find(e => e.id === 'wallabag')!)).toBe('approved');
  });

  it('uses Guatemalan voseo in Utilibre-owned Spanish copy', () => {
    expect(es['home.title']).toContain('necesitás');
    expect(es['home.catalog.empty']).toContain('Borrá');
    expect(catalog.find((entry) => entry.id === 'freshrss')?.help?.es).toContain('tenés');
    const spanish = [...Object.values(es), ...catalog.map((entry) => `${entry.description.es} ${entry.help?.es ?? ''}`)].join(' ');
    expect(spanish).not.toMatch(/\b(tienes|puedes|necesitas|quieres|haz|elige|navega)\b/i);
  });
  it('has exactly the same stable keys in English and Spanish', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    expect(Object.values(es).every((value) => value.trim().length > 0)).toBe(true);
  });

  it('credits upstream developers and invites direct support in both languages', () => {
    expect(en['support.upstream.body']).toContain('hosts and integrates');
    expect(en['support.upstream.body']).toContain('Most of the work');
    expect(en['support.upstream.body']).toContain('supporting those projects directly');
    expect(es['support.upstream.body']).toContain('aloja e integra');
    expect(es['support.upstream.body']).toContain('La mayor parte del trabajo');
    expect(es['support.upstream.body']).toContain('apoyar también directamente a esos proyectos');
  });

  it('labels the repository license and third-party notices clearly in both languages', () => {
    expect(en['software.documents.license']).toContain('LICENSE');
    expect(en['software.documents.notices']).toContain('THIRD_PARTY_NOTICES');
    expect(es['software.documents.license']).toContain('LICENSE');
    expect(es['software.documents.notices']).toContain('THIRD_PARTY_NOTICES');
  });

  it('explains the public data path without exposing operator release instructions', () => {
    const english = en['privacy.portal.body'];
    const spanish = es['privacy.portal.body'];
    expect(english).toContain('Cloudflare');
    expect(english).toContain('network address and request headers');
    expect(english).toContain('binternet.utilibre.org, newsletters.utilibre.org and aliases.utilibre.org use Cloudflare’s HTTP proxy');
    expect(english).toContain('search.utilibre.org and speed.utilibre.org connect directly to the HTTPS edge');
    expect(english).not.toContain('should be checked before each release');
    expect(spanish).toContain('Cloudflare');
    expect(spanish).toContain('dirección de red');
    expect(spanish).toContain('binternet.utilibre.org, newsletters.utilibre.org y aliases.utilibre.org usan el proxy HTTP de Cloudflare');
    expect(spanish).toContain('search.utilibre.org y speed.utilibre.org se conectan directamente al borde HTTPS');
    expect(spanish).not.toContain('Se debe comprobar');
  });

  it('discloses AI-assisted development without claiming an independent audit', () => {
    expect(en['transparency.development.body']).toContain('OpenAI Codex');
    expect(en['transparency.development.body']).toContain('no independent human code or security audit is claimed');
    expect(es['transparency.development.body']).toContain('OpenAI Codex');
    expect(es['transparency.development.body']).toContain('no se afirma que haya existido una auditoría independiente');
  });

  it('gives every catalog entry complete bilingual privacy fields', () => {
    for (const entry of catalog) {
      expect(entry.id).toMatch(/^[a-z0-9-]+$/);
      expect(entry.name.en.length).toBeGreaterThan(1);
      expect(entry.name.es.length).toBeGreaterThan(1);
      expect(entry.description.en.length).toBeGreaterThan(10);
      expect(entry.description.es.length).toBeGreaterThan(10);
      expect(entry.dataFlow.en.length).toBeGreaterThan(10);
      expect(entry.dataFlow.es.length).toBeGreaterThan(10);
      expect(entry.labels.length).toBeGreaterThan(0);
      expect(entry.license.length).toBeGreaterThan(1);
      if (entry.upstreamSourceUrl) expect(entry.upstreamProject.length).toBeGreaterThan(1);
      if (entry.upstreamProject) expect(entry.upstreamSourceUrl).toMatch(/^https:\/\//);
    }
  });

  it('ties every public entry to an independently maintained upstream application', () => {
    for (const entry of catalog) {
      expect(entry.providerId.length).toBeGreaterThan(1);
      expect(entry.upstreamProject.length).toBeGreaterThan(1);
      expect(entry.upstreamSourceUrl).toMatch(/^https:\/\//);
      expect(entry.implementation).toMatch(/^(upstream-application|integration-glue)$/);
    }
  });

  it('marks only the verified account-backed services with their public access mode', () => {
    const accountAccess = Object.fromEntries(catalog
      .filter((entry) => entry.accountAccess)
      .map((entry) => [entry.id, entry.accountAccess]));

    expect(accountAccess).toEqual({
      grist: 'closed-registration', candlr: 'closed-registration', bookplate: 'closed-registration',
      wallabag: 'invite-required',
      addy: 'closed-registration',
      projects: 'closed-registration',
      trip: 'closed-registration',
      donetick: 'closed-registration',
      beaverhabits: 'invite-required',
      calino: 'invite-required', radicale: 'invite-required',
      wishlist: 'invite-required', kitchenowl: 'closed-registration', opengist: 'closed-registration', linkding: 'closed-registration', vikunja: 'invite-required', bytestash: 'closed-registration',
      liberaforms: 'invite-required',
      galene: 'invite-required',
      freshrss: 'closed-registration',
      'reactive-resume': 'closed-registration',
      penpot: 'closed-registration',
      actual: 'invite-required',
      rallly: 'invite-required',
      wakapi: 'closed-registration',
      fmd: 'invite-required',
    });
  });

  it('discloses the local parsing and later proxy navigation of the private router', () => {
    const router = catalog.find((entry) => entry.id === 'private-router');
    expect(router?.labels).toEqual(['local', 'server', 'proxy']);
    expect(router?.filesUploaded).toBe(false);
  });

  it('describes Redlib as a proxied service with honest operational limits', () => {
    const redlib = catalog.find((entry) => entry.id === 'redlib');
    expect(redlib?.labels).toEqual(['server', 'proxy']);
    expect(redlib?.operationalStatus).toBe('operational');
    expect(redlib?.filesUploaded).toBe(false);
    expect(redlib?.dataFlow.en).toContain('Redlib → Reddit');
    expect(redlib?.retention.en).toContain('first-party cookie');
    const recipe = JSON.parse(readFileSync(new URL('../../../config/redlib/recipe.json', import.meta.url), 'utf8'));
    expect(recipe.source.revision).toMatch(/^[a-f0-9]{40}$/);
    expect(redlib?.installedVersion).toContain(recipe.source.revision.slice(0, 7));
  });

});
