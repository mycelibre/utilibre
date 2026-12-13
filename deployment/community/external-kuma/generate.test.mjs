import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTargets, uncoveredServices, withReleaseTargets } from './generate.mjs';

test('enabled search uses its lightweight health route', () => {
  const result = buildTargets({
    publicPortalOrigin: 'https://utilibre.org',
    enabledServices: ['searxng'],
    publicSearchUrl: 'https://search.utilibre.org/',
  });
  assert.equal(result.enabledServiceCount, 1);
  assert.deepEqual(result.targets.map(target => target.id), ['portal-health', 'portal-page', 'searxng']);
  assert.equal(result.targets[2].url, 'https://search.utilibre.org/healthz');
});

test('release targets retain catalogue coverage and add the unlisted preview monitor', () => {
  const config = {
    publicPortalOrigin: 'https://utilibre.org', enabledServices: ['graphite'],
    publicGraphiteUrl: 'https://graphite.utilibre.org/',
  };
  const graphite = { id: 'graphite', name: 'Utilibre Vector', group: 'Creative', type: 'http',
    url: 'https://graphite.utilibre.org/', interval: 300 };
  const preview = { ...graphite, id: 'microstudio-preview', name: 'MicroStudio preview bundle',
    url: 'https://microstudio-run.utilibre.org/all.js' };
  const result = withReleaseTargets(buildTargets(config), [graphite, preview]);
  assert.equal(result.targets.length, 4);
  assert.deepEqual(result.targets.slice(2), [{ ...graphite, services: ['graphite'] }, { ...preview, services: [] }]);
  assert.deepEqual(uncoveredServices(config, result.targets), []);
});

test('GotHub uses the native version route that the browser challenge exempts', () => {
  const result = buildTargets({
    publicPortalOrigin: 'https://utilibre.org',
    enabledServices: ['gothub'],
    publicGothubUrl: 'https://gothub.utilibre.org/',
  });
  assert.deepEqual(result.targets[2].url, 'https://gothub.utilibre.org/api/v1/version');
  assert.equal(result.targets[2].replacesUrl, 'https://gothub.utilibre.org/');
});

test('rejects lookalike and credential-bearing service URLs', () => {
  for (const publicSearchUrl of [
    'https://search.utilibre.org.evil/',
    'https://user:pass@search.utilibre.org/',
    'https://search.utilibre.org/?secret=example',
    'http://search.utilibre.org/',
  ]) {
    assert.throws(() => buildTargets({
      publicPortalOrigin: 'https://utilibre.org',
      enabledServices: ['searxng'], publicSearchUrl,
    }));
  }
});

test('refuses to silently omit an enabled service', () => {
  assert.throws(() => buildTargets({
    publicPortalOrigin: 'https://utilibre.org',
    enabledServices: ['searxng'],
  }), /without a monitor target/);
});

test('reports new public services missing from the offsite inventory', () => {
  const config = {
    publicPortalOrigin: 'https://utilibre.org',
    enabledServices: ['searxng', 'graphite'],
    publicSearchUrl: 'https://search.utilibre.org/',
    publicGraphiteUrl: 'https://graphite.utilibre.org/',
  };
  assert.deepEqual(uncoveredServices(config, [{ services: ['searxng'] }]), ['graphite']);
  assert.deepEqual(uncoveredServices(config, buildTargets(config).targets), []);
});
