import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTargets, monitorInventoryIssues, uncoveredServices, withReleaseTargets } from './generate.mjs';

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

test('inventory checks the exact endpoint, service membership and period even at equal totals', () => {
  const config = {
    publicPortalOrigin: 'https://utilibre.org', enabledServices: ['searxng', 'graphite'],
    publicSearchUrl: 'https://search.utilibre.org/', publicGraphiteUrl: 'https://graphite.utilibre.org/',
  };
  const base = buildTargets(config);
  const releases = [{ ...base.targets.find(t=>t.id==='graphite'), interval: 300 }];
  const expected = withReleaseTargets(base, releases);
  const check = (manifest, input = config) => monitorInventoryIssues(input, manifest, releases);
  assert.deepEqual(check(expected), []);
  assert.deepEqual(check({ ...expected, targets: expected.targets.toReversed() }), []);
  assert.ok(check(base).length);
  assert.ok(check(expected, { ...config, enabledServices: [...config.enabledServices, 'graphite'] }).length);
  for (const change of [
    m=>m.targets[0].url='https://example.invalid/sensitive',
    m=>m.targets[1].type='port',
    m=>m.targets[0].name='other',
    m=>m.targets[2].services=['searxng','graphite'],
    m=>m.targets[3].services.push('graphite'),
    m=>[m.targets[2].services,m.targets[3].services]=[m.targets[3].services,m.targets[2].services],
    m=>m.targets[1]=m.targets[0],
    m=>m.targets.pop(),
    m=>m.targets.push({id:'sensitive',services:[]}),
    m=>m.enabledServiceCount--,
    m=>delete m.targets
  ]) {
    const actual = structuredClone(expected);
    change(actual);
    const issues = check(actual);
    assert.ok(issues.length);
    assert.doesNotMatch(issues.join(), /sensitive|https:/);
  }
});
