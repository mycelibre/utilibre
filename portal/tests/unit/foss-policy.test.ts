import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/catalog/catalog';
import { assertFossCatalogPolicy, reviewedFossProviders } from '../../src/catalog/upstreams';
import { parseRoute } from '../../src/routes';

const retiredRoutes: ReadonlyArray<readonly [string, string]> = [
  ['download-media', 'descargar-contenido'],
  ['image-resize', 'redimensionar-imagen'],
  ['image-compress', 'comprimir-imagen'],
  ['image-convert', 'convertir-imagen'],
  ['remove-image-metadata', 'quitar-metadatos-imagen'],
  ['pdf-merge', 'combinar-pdf'],
  ['pdf-extract', 'extraer-paginas-pdf'],
  ['pdf-rotate', 'rotar-paginas-pdf'],
  ['pdf-reorder', 'reordenar-pdf'],
  ['file-hashes', 'hashes-archivo'],
  ['file-information', 'informacion-archivo'],
  ['json', 'json'],
  ['base64', 'base64'],
  ['url-encoding', 'codificacion-url'],
  ['uuid', 'uuid'],
  ['qr-generate', 'generar-qr'],
  ['qr-read', 'leer-qr'],
  ['webhook-signature', 'verificar-firma-webhook'],
  ['openapi', 'openapi'],
  ['jwt-inspect', 'inspeccionar-jwt'],
  ['jwt-generate', 'generar-jwt'],
  ['http-curl', 'http-curl'],
  ['regex', 'expresiones-regulares'],
  ['cron', 'cron'],
  ['timestamp', 'marcas-de-tiempo'],
  ['text-hashes', 'hashes-texto'],
  ['http-request', 'solicitud-http'],
  ['http-headers', 'cabeceras-http'],
  ['websocket', 'websocket'],
  ['sse', 'eventos-sse'],
  ['webhook-inbox', 'buzon-webhook'],
  ['dns-lookup', 'consulta-dns'],
];

describe('FOSS-only public capability policy', () => {
  it('accepts only the retained independently maintained hosted applications', () => {
    expect(() => assertFossCatalogPolicy(catalog)).not.toThrow();
    expect(catalog).toHaveLength(125);
    expect(catalog.find(entry => entry.id === 'translite')?.license).toBe('Unlicense');
    expect(catalog.every((entry) => entry.upstreamProject && entry.upstreamSourceUrl && entry.license && entry.installedVersion)).toBe(true);
    expect(catalog.filter((entry) => entry.kind === 'integration').map((entry) => entry.id)).toEqual(['private-router']);
    expect(catalog.filter((entry) => entry.portalSurface === 'integration-glue').map((entry) => entry.id)).toEqual(['private-router']);

    const referencedProviders = new Set(catalog.map((entry) => entry.providerId));
    expect([...referencedProviders].sort()).toEqual(Object.keys(reviewedFossProviders).sort());
    expect([...referencedProviders].sort()).toEqual(['blockbench', 'bookplate', 'candlr', 'fossflow', 'glyphr', 'graphite', 'grid', 'grist', 'jscad', 'microstudio', 'openplan3d', 'openreel', 'vvveb', '13ft', 'actual', 'addy', 'anonymousoverflow', 'audiomass', 'autoredact', 'beaverhabits', 'bentopdf', 'biblioreads', 'binternet', 'bookbinder', 'breezewiki', 'bytestash', 'c2pa', 'calino', 'chartdb', 'chhoto', 'chitchatter', 'cryptpad', 'cyberchef', 'degoog', 'donetick', 'drawdb', 'drawio', 'excalidraw', 'family-chess', 'fmd', 'freetar', 'fourget', 'freshrss', 'galene', 'gathio', 'gothub', 'gravity', 'hatsh', 'image-scrubber', 'ittools', 'jupyterlite', 'kitchenowl', 'kittygram', 'knit', 'kokoro-web', 'liberaforms', 'libremdb', 'librespeed', 'link-cleaner', 'linkding', 'livecodes', 'lrclib', 'mapshaper', 'markmap', 'mezzo', 'minipaint', 'miniqr', 'moocup', 'moodist', 'mumble', 'newsletters', 'newton', 'ntfy', 'numbat', 'omnitools', 'one-file-core', 'opengist', 'openresume', 'opentimestamps', 'pairdrop', 'penpot', 'pollaris', 'privatebin', 'priviblur', 'projects', 'qr-offline', 'radicale', 'rallly', 'rawgraphs', 'razzia', 'reactive-resume', 'redlib', 'rimgo', 'rssbridge', 'rustpad', 'safetwitch', 'searxng', 'sketchforge', 'spliit', 'structables', 'super-productivity', 'svgedit', 'texlyre', 'tiddlywiki', 'translite', 'trip', 'unfurl', 'uptime-kuma', 'vert', 'vikunja', 'wakapi', 'wallabag', 'wbo', 'whisper-web', 'wishlist', 'wikimore', 'yopass', 'zip-manager'].sort());

    const repositoryRoot = new URL('../../../', import.meta.url);
    for (const provider of Object.values(reviewedFossProviders)) {
      expect(provider.role).toBe('public-application');
      expect(provider.maintainer).toBe('independent-upstream');
      expect(provider.selfHostable).toBe(true);
      expect(provider.reviewedSourceUrl).toMatch(/\/(?:tree|src\/commit)\//);
      expect(provider.reviewedSourceUrl).not.toMatch(/\/(?:main|master|current|latest)(?:\/|$)/i);
      expect(provider.licenseEvidenceUrls.length).toBeGreaterThan(0);
      for (const evidenceUrl of provider.licenseEvidenceUrls) expect(evidenceUrl).toMatch(/^https:\/\//);
      expect(provider.selfHostingEvidenceUrl).toMatch(/^https:\/\//);
      expect(provider.maintenanceEvidenceUrl).toMatch(/^https:\/\//);
      expect(provider.artifactReference).not.toMatch(/(?:^|[:/])latest(?:$|[@:/])/i);
      const localArtifactPath = provider.artifactReference.split('+', 2)[1];
      if (localArtifactPath) expect(existsSync(new URL(localArtifactPath, repositoryRoot))).toBe(true);
      expect(existsSync(new URL(provider.reviewDocument, repositoryRoot))).toBe(true);
      expect(provider.reviewedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('keeps every eliminated and unpublished application out of public inventory', () => {
    const removed = ['cobalt', 'healthchecks', 'rsshub', 'swagger-editor'];
    for (const id of removed) {
      expect(reviewedFossProviders).not.toHaveProperty(id);
      expect(catalog.find((entry) => entry.id === id)).toBeUndefined();
    }
  });

  it('discloses the added search recipients without presenting them as hosted services', () => {
    const search = catalog.find((entry) => entry.id === 'searxng');
    expect(search?.upstreamServices).toEqual(expect.arrayContaining([
      'Mwmbl', 'Ask Ubuntu', 'Super User', 'ManKier',
      'Google Custom Search web/images (Blackle partner identifier)',
    ]));
    for (const name of ['Mwmbl', 'Ask Ubuntu', 'Super User', 'ManKier']) {
      expect(catalog.some((entry) => entry.upstreamProject === name)).toBe(false);
    }
  });

  it('keeps only the Redlib URL parser as portal-native tool code', () => {
    const toolFiles = walkFiles(new URL('../../src/tools/', import.meta.url)).sort();
    expect(toolFiles).toEqual(['private-router.ts']);

    const serverSource = readFileSync(new URL('../../server/server.mjs', import.meta.url), 'utf8');
    expect(serverSource).not.toMatch(/\/_portal\/developer|webhook-inbox|webhook-inboxes|dnsLookup|DNS_LOOKUP/);
  });

  it('fails closed for every retired bilingual tool route', () => {
    expect(retiredRoutes).toHaveLength(32);
    for (const [english, spanish] of retiredRoutes) {
      expect(parseRoute(`/en/tools/${english}`)?.page).toBe('not-found');
      expect(parseRoute(`/es/herramientas/${spanish}`)?.page).toBe('not-found');
    }
  });
});

function walkFiles(directory: URL, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relative = `${prefix}${entry.name}`;
    if (entry.isDirectory()) return walkFiles(new URL(`${entry.name}/`, directory), `${relative}/`);
    return entry.isFile() ? [relative] : [];
  });
}

describe('review gates for new catalog entries', () => {
  it('rejects a service relabeled as custom code and an integration claiming an upstream UI', () => {
    const service = catalog.find(entry => entry.id === 'opentimestamps')!;
    const integration = catalog.find(entry => entry.id === 'private-router')!;
    expect(() => assertFossCatalogPolicy([{ ...service, implementation: 'integration-glue' }])).toThrow('upstream application');
    expect(() => assertFossCatalogPolicy([{ ...integration, portalSurface: 'upstream-interface' }])).toThrow('glue only');
    expect(() => assertFossCatalogPolicy([{ ...service, installedVersion: 'unreviewed' }])).toThrow('disagrees');
  });

  it('requires complete license, revision and source evidence for a new provider', () => {
    const entry = catalog.find(item => item.id === 'opentimestamps')!;
    const provider = reviewedFossProviders[entry.providerId];
    try {
      for (const [changes, error] of [
        [{ licenseEvidenceUrls: [] }, 'license evidence'],
        [{ maintenanceEvidenceUrl: '' }, 'incomplete HTTPS'],
        [{ artifactReference: 'example:latest' }, 'immutable'],
      ] as const) {
        reviewedFossProviders[entry.providerId] = { ...provider, ...changes };
        expect(() => assertFossCatalogPolicy([entry])).toThrow(error);
      }
      Reflect.deleteProperty(reviewedFossProviders, entry.providerId);
      expect(() => assertFossCatalogPolicy([entry])).toThrow('no reviewed independent');
    } finally { reviewedFossProviders[entry.providerId] = provider; }
    expect(() => assertFossCatalogPolicy([entry])).not.toThrow();
  });
});
