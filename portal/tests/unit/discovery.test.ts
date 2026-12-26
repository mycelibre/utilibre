import { describe, expect, it } from 'vitest';
import { catalog, catalogEntry } from '../../src/catalog/catalog';
import {
  allEntries,
  discoverEntries,
  discoveryGroups,
  entryLaunch,
  entryGroup,
  immediatelyUsable,
  featuredEntries,
  groupEntries,
  launchableEntries,
  normalizeCatalogSearch,
  rankCatalogEntries,
  searchEntries,
} from '../../src/catalog/discovery';
import type { PublicConfig } from '../../src/config';

const baseConfig: PublicConfig = {
  publicCollabUrl: '',
  publicMindmapUrl: '',
  publicMapsUrl: '', publicCalcUrl: '', publicPlanUrl: '',
  publicPadUrl: '', publicFormsUrl: '', publicMeetUrl: '',
  publicWhiteboardUrl: '', publicSvgUrl: '', publicCyberchefUrl: '', publicScrubUrl: '',
  publicZipUrl: '', publicChartsUrl: '', publicAudioUrl: '', publicPaintUrl: '',
  publicPortalOrigin: 'https://utility.example',
  publicLyricsUrl: '',
  publicMumbleUrl: '',
  publicDegoogUrl: '',
  publicBooksUrl: '', publicQrToolsUrl: '', publicInstagramUrl: '', publicFourgetUrl: '', publicOverflowUrl: '', publicTwitchUrl: '',
  projectName: 'Utilibre', projectTagline: '', projectTaglineEn: '', projectTaglineEs: '',
  sourceCodeUrl: '', supportUrl: '', contactUrl: '', publicSearchUrl: '', publicRedditUrl: '',
  publicRssUrl: '', publicPasteUrl: '', enabledServices: [], defaultLanguage: 'en',
  publicPdfUrl: '', publicConvertUrl: '', publicToolsUrl: '', publicDeveloperToolsUrl: '',
  publicEncryptUrl: '', publicDrawUrl: '', publicQrUrl: '',
  publicBridgeUrl: '', publicNotifyUrl: '', publicSecretUrl: '', publicDropUrl: '', publicStatusUrl: '',
  publicPythonUrl: '', publicTranscribeUrl: '', publicWakapiUrl: '', listedServices: [],
  publicResumeUrl: '', publicDesignUrl: '', publicBudgetUrl: '',
  publicPollUrl: '', publicTumblrUrl: '', publicTenorUrl: '', publicFmdUrl: '', publicPollarisUrl: '', publicBinternetUrl: '',
  publicGothubUrl: '',
  publicTranslateUrl: '',
  searxngDeployedVersion: '',
  privatebinDeployedVersion: '',
};

function config(overrides: Partial<PublicConfig> = {}): PublicConfig {
  return { ...baseConfig, ...overrides };
}

const hostedConfig = config({
  enabledServices: ['searxng', 'redlib', 'freshrss', 'privatebin'],
  publicSearchUrl: 'https://search.example.test/',
  publicRedditUrl: 'https://reddit.example.test/',
  publicRssUrl: 'https://rss.example.test/',
  publicPasteUrl: 'https://paste.example.test/',
});

describe('catalog discovery metadata', () => {
  it('launches the Graphite-based editor and keeps microStudio behind its release gate', () => {
    const setup = config({ enabledServices: ['graphite', 'microstudio', 'vvveb', 'grist'], listedServices: ['graphite', 'microstudio'], publicGraphiteUrl: 'https://graphite.utilibre.org/', publicMicrostudioUrl: 'https://microstudio.utilibre.org/', publicVvvebUrl: 'https://vvveb.utilibre.org/', publicGristUrl: 'https://grist.utilibre.org/' });
    expect(entryLaunch(catalogEntry('graphite')!, 'en', setup)?.href).toBe('https://graphite.utilibre.org/');
    expect(immediatelyUsable(catalogEntry('graphite')!, setup)).toBe(true);
    expect(entryLaunch(catalogEntry('microstudio')!, 'en', setup)).toBeNull();
    expect(immediatelyUsable(catalogEntry('microstudio')!, setup)).toBe(false);
    const publicIds = discoverEntries(setup, 'es', { view: 'public' }).map(e => e.id);
    expect(publicIds).toContain('vvveb');
    expect(publicIds).toContain('graphite');
    expect(publicIds).not.toContain('grist');
    expect(publicIds).not.toContain('microstudio');
  });
  it('lists Wallabag under accounts without promising anonymous use or SSO', () => {
    const setup = config({ enabledServices: ['wallabag'], publicWallabagUrl: 'https://wallabag.utilibre.org/' });
    const reader = catalogEntry('wallabag')!;
    expect(entryLaunch(reader, 'es', setup)?.href).toBe('https://wallabag.utilibre.org/');
    expect(immediatelyUsable(reader, setup)).toBe(false);
    expect(discoverEntries(setup, 'en', { view: 'accounts' }).map(e => e.id)).toContain('wallabag');
    expect(discoverEntries(setup, 'es', { view: 'public' }).map(e => e.id)).not.toContain('wallabag');
    expect(entryLaunch(reader, 'en', config())).toBeNull();
  });
  it('ranks task titles above incidental export formats in both languages', () => {
    const listed = config({ listedServices: catalog.map(e => e.serviceId ?? e.id) });
    for (const lang of ['en', 'es'] as const) {
      const results = searchEntries(listed, lang, 'pdf');
      expect(results[0]?.id).toBe('bentopdf');
      expect(results.map(e => e.id)).toEqual(discoverEntries(listed, lang, { query: 'PDF', view: 'all' }).map(e => e.id));
      expect(rankCatalogEntries(catalog, lang, catalogEntry('bentopdf')!.name[lang])[0]?.id).toBe('bentopdf');
    }
    expect(searchEntries(listed, 'es', 'quitar fondo')[0]?.id).toBe('omni-background');
    expect(searchEntries(listed, 'es', 'CODIGO QR').map(e => e.id)).toContain('qr-offline');
    expect(searchEntries(listed, 'es', 'pdf impossibleterm')).toEqual([]);
    expect(searchEntries(listed, 'es', '   ')).toEqual([]);
    expect(discoverEntries(listed, 'en', { query: 'pdf', view: 'public' })).toEqual([]);
  });
  it('lists the tested temporary whiteboard in Use now, not pilots', () => {
    const setup = config({ enabledServices: ['wbo'], publicCollabUrl: 'https://collab.example/' });
    const board = catalogEntry('wbo')!;
    expect(entryLaunch(board, 'es', setup)?.href).toBe('https://collab.example/?lang=es');
    expect(immediatelyUsable(board, setup)).toBe(true);
    expect(discoverEntries(setup, 'en', { view: 'pilots' }).map(e => e.id)).not.toContain('wbo');
    expect(discoverEntries(setup, 'en', { view: 'public' }).map(e => e.id)).toContain('wbo');
    expect(discoverEntries(setup, 'en', { query: 'collab' }).map(e => e.id)).toEqual(['wbo']);
    expect(discoverEntries(setup, 'es', { query: 'pizarra compartida' }).map(e => e.id)).toEqual(['wbo']);
    expect(discoverEntries(setup, 'en', { view: 'public', query: 'collab' }).map(e => e.id)).toEqual(['wbo']);
  });
  it('keeps reviewed applications and one narrow integration', () => {
    expect(catalog.map((entry) => entry.id)).toEqual([
      'openplan3d', 'blockbench', 'glyphr', 'jscad', 'fossflow', 'vvveb', 'grid', 'openreel', 'graphite', 'grist', 'candlr', 'bookplate', 'microstudio',
      'texlyre', 'librespeed', 'one-file-core', 'tiddlywiki', 'moocup', 'rustpad', 'livecodes', 'autoredact', 'gravity', 'knit', 'newton', 'family-chess', 'projects', 'trip', 'wallabag', 'donetick', 'beaverhabits', 'kokoro-web',
      'newsletters', 'addy',
      'spliit', 'wishlist', 'kitchenowl', 'opengist', 'linkding', 'vikunja', 'bytestash', 'openresume',
      'calino', 'radicale', 'chitchatter', 'gathio', 'link-cleaner', 'razzia', 'chhoto', 'unfurl', '13ft', 'structables', 'wikimore', 'freetar',
      'moodist', 'sketchforge', 'chartdb', 'drawdb', 'bookbinder',
      'cryptpad', 'liberaforms', 'galene', 'wbo',
      'pollaris',
      'reactive-resume', 'penpot', 'actual', 'rallly', 'breezewiki', 'wakapi', 'priviblur', 'mezzo', 'fmd',
      'lrclib', 'libremdb', 'degoog', 'fourget', 'safetwitch', 'anonymousoverflow', 'kittygram', 'rimgo', 'mumble', 'biblioreads', 'gothub', 'binternet',
      'translite', 'whisper-web', 'jupyterlite',
      'rssbridge', 'ntfy', 'yopass', 'pairdrop', 'uptime-kuma',
      'super-productivity', 'mapshaper', 'numbat', 'markmap', 'excalidraw', 'svgedit', 'cyberchef', 'image-scrubber',
      'zip-manager', 'rawgraphs', 'audiomass', 'minipaint',
      'omni-background', 'omni-image-editor', 'omni-compress-image', 'omni-trim-audio', 'omni-csv-json', 'omni-deduplicate',
      'bentopdf', 'vert', 'omnitools', 'hatsh', 'drawio', 'miniqr', 'qr-offline', 'ittools',
      'searxng', 'freshrss', 'redlib', 'privatebin', 'private-router', 'opentimestamps', 'c2pa',
    ]);
    expect(catalog.every((entry) => discoveryGroups.includes(entryGroup(entry)))).toBe(true);
    expect(discoveryGroups).toHaveLength(5);
    for (const group of discoveryGroups) expect(catalog.some((entry) => entryGroup(entry) === group)).toBe(true);
    expect(catalog.filter((entry) => entry.featuredOrder !== undefined)
      .sort((left, right) => (left.featuredOrder ?? 0) - (right.featuredOrder ?? 0))
      .map((entry) => entry.id))
      .toEqual(['bentopdf', 'vert', 'zip-manager', 'omnitools', 'omni-background', 'omni-image-editor', 'omni-compress-image', 'omni-trim-audio', 'omni-csv-json', 'omni-deduplicate', 'hatsh', 'drawio', 'rawgraphs', 'audiomass', 'minipaint', 'excalidraw', 'svgedit', 'cyberchef', 'image-scrubber', 'markmap', 'miniqr', 'drawdb', 'bookbinder', 'moodist', 'sketchforge', 'chartdb', 'ittools', 'searxng', 'redlib', 'privatebin', 'freshrss', 'rssbridge', 'ntfy', 'yopass', 'pairdrop', 'uptime-kuma', 'whisper-web', 'jupyterlite', 'reactive-resume', 'penpot', 'actual', 'rallly', 'breezewiki', 'wakapi', 'mapshaper', 'priviblur', 'numbat', 'mezzo', 'super-productivity', 'fmd', 'pollaris', 'binternet', 'gothub', 'translite', 'biblioreads', 'fourget', 'anonymousoverflow', 'safetwitch', 'qr-offline', 'kittygram', 'rimgo', 'mumble', 'degoog', 'lrclib']);
  });

  it('keeps unrequested retired applications out of the catalog', () => {
    const removedIds = ['cobalt', 'healthchecks', 'rsshub', 'swagger-editor'];
    expect(catalog.filter((entry) => removedIds.includes(entry.id))).toEqual([]);
    expect(new Set(catalog.map((entry) => entry.kind))).toEqual(new Set(['service', 'integration']));
  });
});

describe('config-gated catalog discovery', () => {
  it('gates LibreSpeed on configuration and preserves native language paths', () => {
    const pending = config({ publicSpeedUrl: 'https://speed.utilibre.org/', listedServices: ['librespeed'] });
    const entry = catalogEntry('librespeed')!;
    expect(entryLaunch(entry, 'es', pending)).toBeNull();
    expect(discoverEntries(pending, 'es', { view: 'public' })).not.toContain(entry);
    expect(discoverEntries(pending, 'es', { view: 'pilots' })).toContain(entry);
    expect(searchEntries(pending, 'es', 'velocidad')[0]?.id).toBe('librespeed');
    const released = { ...pending, enabledServices: ['librespeed'] };
    expect(entryLaunch(entry, 'es', released)?.href).toBe('https://speed.utilibre.org/es.html');
    expect(entryLaunch(entry, 'en', released)?.href).toBe('https://speed.utilibre.org/');
    expect(discoverEntries(released, 'es', { view: 'public' })).toContain(entry);
  });
  it('keeps a configured but unreleased mind map in pending discovery, not public tasks', () => {
    const pending = config({ publicMindmapUrl: 'https://mindmap.example/', listedServices: ['markmap'] });
    const entry = catalogEntry('markmap')!;
    expect(entryLaunch(entry, 'es', pending)).toBeNull();
    expect(discoverEntries(pending, 'es', { view: 'public' })).not.toContain(entry);
    expect(discoverEntries(pending, 'es', { view: 'pilots' })).toContain(entry);
    const released = { ...pending, enabledServices: ['markmap'] };
    expect(entryLaunch(entry, 'es', released)?.href).toBe('https://mindmap.example/?lang=es');
    expect(discoverEntries(released, 'es', { view: 'public', query: 'mapa mental' })).toContain(entry);
  });
  it('opens searchable tasks directly in the configured parent application and language', () => {
    const enabled = config({ enabledServices: ['omnitools'], publicToolsUrl: 'https://tools.example.test/' });
    const task = catalogEntry('omni-background')!;
    expect(entryLaunch(task, 'es', enabled)?.href).toBe('https://tools.example.test/image-generic/remove-background?lng=es');
    expect(searchEntries(enabled, 'es', 'quitar fondo').map(entry => entry.id)).toContain('omni-background');
    expect(searchEntries(enabled, 'en', 'trim recording').map(entry => entry.id)).toContain('omni-trim-audio');
    expect(groupEntries(enabled, 'en', 'media').map(entry => entry.id)).toContain('omni-image-editor');
    expect(entryLaunch(task, 'en', config({ publicToolsUrl: enabled.publicToolsUrl }))).toBeNull();
    expect(entryLaunch(task, 'en', config({ enabledServices: ['omnitools'] }))).toBeNull();
  });

  it('uses Spanish in the new applications that support it', () => {
    const enabled = config({ enabledServices: ['zip-manager', 'minipaint'], publicZipUrl: 'https://zip.example.test/', publicPaintUrl: 'https://paint.example.test/' });
    expect(entryLaunch(catalogEntry('zip-manager')!, 'es', enabled)?.href).toBe('https://zip.example.test/?lang=es');
    expect(entryLaunch(catalogEntry('minipaint')!, 'es', enabled)?.href).toBe('https://paint.example.test/?lang=es');
  });
  it('hides withdrawn Whisper even if its old address remains configured', () => {
    const withdrawn = { ...hostedConfig, publicTranscribeUrl: 'https://transcribe.example.test/' };
    expect(allEntries(withdrawn, 'en').map((entry) => entry.id)).not.toContain('whisper-web');
    expect(featuredEntries(withdrawn).map((entry) => entry.id)).not.toContain('whisper-web');
    for (const language of ['en', 'es'] as const) {
      expect(searchEntries(withdrawn, language, 'whisper')).toEqual([]);
      expect(entryLaunch(catalogEntry('whisper-web')!, language, withdrawn)).toBeNull();
    }
  });
  it('replaces Dumb with explicitly enabled LRCLIB and does not invent Spanish support', () => {
    expect(catalogEntry('dumb')).toBeUndefined();
    const entry = catalogEntry('lrclib')!;
    expect(entry.upstreamProject).toBe('LRCLIB');
    expect(entryLaunch(entry, 'es', config({publicLyricsUrl:'https://lyrics.utilibre.org/'}))).toBeNull();
    expect(entryLaunch(entry, 'es', config({publicLyricsUrl:'https://lyrics.utilibre.org/',enabledServices:['lrclib']}))?.href).toBe('https://lyrics.utilibre.org/');
    expect(entry.help?.es).toContain('inglés');
  });
  it('opens Mumble in its native client only when explicitly enabled', () => {
    const entry=catalogEntry('mumble')!;
    const url='mumble://mumble.utilibre.org:64738/';
    expect(entryLaunch(entry,'es',config({publicMumbleUrl:url}))).toBeNull();
    expect(entryLaunch(entry,'es',config({enabledServices:['mumble'],publicMumbleUrl:url}))?.href).toBe(url);
  });
  it('launches the verified DeGoog deployment only when configured and enabled', () => {
    const entry=catalogEntry('degoog')!;
    expect(entryLaunch(entry,'es',config({publicDegoogUrl:'https://degoog.utility.test/'}))).toBeNull();
    expect(entryLaunch(entry,'es',config({enabledServices:['degoog']}))).toBeNull();
    expect(entryLaunch(entry,'es',config({enabledServices:['degoog'],publicDegoogUrl:'https://degoog.utility.test/'}))).not.toBeNull();
  });
  it('keeps prepared Gram and QR addresses unlaunchable until explicitly enabled', () => {
    const pending = config({ listedServices: ['kittygram', 'qr-offline'], publicInstagramUrl: 'https://gram.utilibre.org/', publicQrToolsUrl: 'https://qrtools.utilibre.org/' });
    expect(entryLaunch(catalogEntry('kittygram')!, 'en', pending)).toBeNull();
    expect(entryLaunch(catalogEntry('qr-offline')!, 'es', pending)).toBeNull();
    const ready = {...pending, enabledServices: ['kittygram', 'qr-offline']};
    expect(entryLaunch(catalogEntry('kittygram')!, 'es', ready)?.href).toBe('https://gram.utilibre.org/');
    expect(entryLaunch(catalogEntry('qr-offline')!, 'es', ready)?.href).toBe('https://qrtools.utilibre.org/?lang=es');
  });
  it('lists explicitly requested pending services without enabling their launch', () => {
    const listedServices = ['whisper-web', 'jupyterlite', 'reactive-resume', 'penpot', 'actual', 'rallly', 'breezewiki', 'wakapi', 'priviblur', 'mezzo', 'fmd'];
    const pending = config({ listedServices });
    expect(featuredEntries(pending).map(e => e.id)).toEqual(['opentimestamps', 'c2pa']);
    expect(allEntries(pending, 'en').map((entry) => entry.id).sort()).toEqual([...listedServices, 'opentimestamps', 'c2pa'].sort());
    for (const id of listedServices) expect(entryLaunch(catalogEntry(id)!, 'es', pending)).toBeNull();
    expect(searchEntries(pending, 'en', 'résumé').map((entry) => entry.id)).toContain('reactive-resume');
    expect(featuredEntries(config({ listedServices: ['cobalt', 'not-a-tool'] }))).toEqual(featuredEntries(baseConfig));
  });

  it('requires an explicit URL for approved and existing accounts', () => {
    const ids = ['donetick','kitchenowl','grist','wakapi'];
    const pilot = config({ enabledServices: [...ids,'penpot'], listedServices: [...ids,'penpot'],
      publicWakapiUrl:'https://wakapi.example.test/', publicDonetickUrl:'https://chores.example.test/',
      publicGristUrl:'https://grist.example.test/', publicKitchenUrl:'https://kitchen.example.test/' });
    for (const id of ids) {
      for (const lang of ['en','es'] as const) expect(entryLaunch(catalogEntry(id)!, lang, pilot)).toBeNull();
    }
    expect(entryLaunch(catalogEntry('penpot')!, 'en', pilot)).toBeNull();
    expect(catalogEntry('wakapi')!.accountAccess).toBe('closed-registration');
    const stale = config({ enabledServices: ['bytestash','candlr','linkding','opengist','projects','trip','actual'],
      publicResumeUrl:'https://cv.example.test/', publicDesignUrl:'https://design.example.test/',
      publicSnippetsUrl:'https://snippets.example.test/', publicBookmarksUrl:'https://bookmarks.example.test/',
      publicSnippetLibraryUrl:'https://library.example.test/', publicCandlrUrl:'https://dates.example.test/',
      publicProjectsUrl:'https://projects.example.test/', publicTripUrl:'https://trip.example.test/',
      publicBudgetUrl:'https://budget.example.test/' });
    for (const id of ['bytestash','candlr','linkding','opengist','projects','trip']) {
      for (const lang of ['en','es'] as const) expect(entryLaunch(catalogEntry(id)!, lang, stale)).toBeNull();
      expect(catalogEntry(id)!.accountAccess).toBe('closed-registration');
    }
    const approved = config({ enabledServices: ['reactive-resume', 'penpot', 'actual'], publicResumeUrl: 'https://cv.example.test/', publicDesignUrl: 'https://design.example.test/', publicBudgetUrl: 'https://budget.example.test/' });
    for (const id of ['reactive-resume', 'penpot', 'actual']) {
      expect(entryLaunch(catalogEntry(id)!, 'en', approved)).not.toBeNull();
      expect(catalogEntry(id)!.accountAccess).toBe('invite-required');
    }
  });
  it('exposes configured services and the bundled verification clients', () => {
    const entries = launchableEntries(config({
      enabledServices: ['searxng', 'redlib', 'cobalt', 'rsshub'],
      publicSearchUrl: 'https://search.example.test/',
      publicRedditUrl: 'https://reddit.example.test/',
    }));
    expect(entries.map((entry) => entry.id)).toEqual(['searxng', 'redlib', 'private-router', 'opentimestamps', 'c2pa']);
  });

  it('opens the embedded-only C2PA inspector in both languages', () => {
    const entry = catalogEntry('c2pa')!;
    expect(immediatelyUsable(entry, baseConfig)).toBe(true);
    expect(entry.labels).toEqual(['local']);
    expect(entry.filesUploaded).toBe(false);
    expect(entry.upstreamServices).toEqual([]);
    for (const language of ['en', 'es'] as const) {
      expect(entryLaunch(entry, language, baseConfig)).toEqual({ href: `/credentials/?lang=${language}`, external: true });
      const query = language === 'es' ? 'firma foto' : 'photo signature';
      expect(discoverEntries(baseConfig, language, { query, view: 'public' })).toContain(entry);
    }
  });

  it('opens the bilingual OpenTimestamps client without a configured backend', () => {
    const entry = catalogEntry('opentimestamps')!;
    expect(immediatelyUsable(entry, baseConfig)).toBe(true);
    expect(entry.labels).toEqual(['local', 'external']);
    expect(entry.filesUploaded).toBe(false);
    for (const language of ['en', 'es'] as const) {
      expect(entryLaunch(entry, language, baseConfig)).toEqual({ href: `/ots/${language}.html`, external: true });
      for (const query of ['.ots', 'OpenTimestamps', language === 'es' ? 'sello de tiempo' : 'verify timestamp']) {
        expect(discoverEntries(baseConfig, language, { query, view: 'public' })).toContain(entry);
      }
    }
    expect(entryLaunch({ ...entry, operationalStatus: 'maintenance' }, 'en', baseConfig)).toBeNull();
  });

  it('features bundled clients without exposing unconfigured services', () => {
    expect(featuredEntries(hostedConfig).map((entry) => entry.id))
      .toEqual(['opentimestamps', 'c2pa']);
    expect(discoverEntries(hostedConfig, 'en', { view: 'public' }).map(e => e.id)).not.toContain('freshrss');
    expect(featuredEntries(baseConfig).map(e => e.id)).toEqual(['opentimestamps', 'c2pa']);
  });

  it('resolves only the Redlib URL router internally', () => {
    expect(entryLaunch(catalogEntry('private-router')!, 'es', hostedConfig))
      .toEqual({ href: '/es/herramientas/abrir-con-privacidad', external: false });
    expect(entryLaunch(catalogEntry('searxng')!, 'en', hostedConfig))
      .toEqual({ href: 'https://search.example.test/', external: true });
    expect(catalogEntry('cobalt')).toBeUndefined();
  });

  it('gates the Redlib router with the same configured service as Redlib', () => {
    expect(entryLaunch(catalogEntry('private-router')!, 'en', config({
      enabledServices: ['redlib'], publicRedditUrl: 'https://reddit.example.test/',
    }))).not.toBeNull();
    expect(entryLaunch(catalogEntry('private-router')!, 'en', config({ enabledServices: ['redlib'] }))).toBeNull();
  });
});

describe('localized catalog filtering', () => {
  it('normalizes case and diacritics in both product languages', () => {
    expect(normalizeCatalogSearch('  BÚSQUEDA  ', 'es')).toBe('busqueda');
    expect(normalizeCatalogSearch('Résumé', 'en')).toBe('resume');
    expect(searchEntries(hostedConfig, 'es', 'BUSQUEDA').map((entry) => entry.id)).toContain('searxng');
    expect(searchEntries(hostedConfig, 'es', 'RSS').map((entry) => entry.id)).toContain('freshrss');
    expect(searchEntries(hostedConfig, 'en', 'PDF')).toEqual([]);
    expect(searchEntries(hostedConfig, 'en', '   ')).toEqual([]);
  });

  it('keeps familiar search terms when task names become clearer', () => {
    const setup = config({
      enabledServices: ['reactive-resume', 'penpot', 'actual', 'jupyterlite', 'svgedit', 'ittools'],
      publicResumeUrl: 'https://cv.example/', publicDesignUrl: 'https://design.example/',
      publicBudgetUrl: 'https://budget.example/', publicPythonUrl: 'https://python.example/',
      publicSvgUrl: 'https://svg.example/', publicDeveloperToolsUrl: 'https://dev.example/',
    });
    for (const [language, query, id] of [
      ['en', 'CV', 'reactive-resume'], ['es', 'CV', 'reactive-resume'],
      ['en', 'collaborative design', 'penpot'], ['es', 'diseño', 'penpot'],
      ['en', 'personal budget', 'actual'], ['es', 'presupuesto personal', 'actual'],
      ['en', 'notebooks', 'jupyterlite'], ['es', 'cuadernos', 'jupyterlite'],
      ['en', 'vectors', 'svgedit'], ['es', 'vectores', 'svgedit'],
      ['en', 'developer', 'ittools'], ['en', 'UUID', 'ittools'], ['es', 'desarrollo', 'ittools'],
    ] as const) {
      expect(searchEntries(setup, language, query).map(entry => entry.id), query).toContain(id);
    }
  });

  it('returns localized task and A–Z views', () => {
    expect(groupEntries(hostedConfig, 'en', 'reading').map((entry) => entry.id)).toEqual(expect.arrayContaining(['freshrss', 'redlib', 'private-router']));
    const all = allEntries(hostedConfig, 'es');
    const names = all.map((entry) => entry.name.es);
    expect(names).toEqual([...names].sort(new Intl.Collator('es', { sensitivity: 'base' }).compare));
  });

  it('finds punctuated task names and still requires every search term', () => {
    const setup = config({ enabledServices: ['miniqr', 'omnitools'], publicQrUrl: 'https://qr.example/', publicToolsUrl: 'https://tools.example/' });
    for (const query of ['QR-code', 'QR code', '“QR code”']) {
      expect(searchEntries(setup, 'en', query).map(entry => entry.id)).toContain('miniqr');
    }
    expect(searchEntries(setup, 'es', 'CÓDIGO—QR').map(entry => entry.id)).toContain('miniqr');
    expect(searchEntries(setup, 'en', 'CSV/JSON').map(entry => entry.id)).toContain('omni-csv-json');
    expect(searchEntries(setup, 'en', 'QR nonexistent')).toEqual([]);
    expect(searchEntries(setup, 'en', '— / …')).toEqual([]);
  });

  it('combines access, category and query without exposing account services by default', () => {
    expect(discoverEntries(hostedConfig, 'en').map((entry) => entry.id))
      .toEqual(['opentimestamps', 'c2pa']);
    expect(discoverEntries(hostedConfig, 'en', { view: 'all', group: 'text-data' }))
      .toEqual(groupEntries(hostedConfig, 'en', 'text-data'));
    expect(discoverEntries(hostedConfig, 'en', { query: 'encrypted' }).map((entry) => entry.id))
      .toEqual(['privatebin']);
    expect(discoverEntries(hostedConfig, 'en', { query: 'encrypted', group: 'reading' })).toEqual([]);
    expect(discoverEntries(hostedConfig, 'en', { view: 'accounts', query: 'rss' }).map(e => e.id)).toEqual(['freshrss']);
  });
  it('keeps pilots and passwords separate from anonymous readiness, without deleting sign-in routes', () => {
    const setup = config({ enabledServices: ['fmd', 'galene', 'rallly', 'mumble', 'uptime-kuma', 'pollaris'], publicFmdUrl: 'https://fmd.example/', publicMeetUrl: 'https://meetings.example/', publicPollUrl: 'https://poll.example/', publicMumbleUrl: 'mumble://voice.example/', publicStatusUrl: 'https://status.example/', publicPollarisUrl: 'https://meet.example/' });
    for (const id of ['fmd', 'galene', 'rallly', 'mumble', 'uptime-kuma']) expect(immediatelyUsable(catalogEntry(id)!, setup)).toBe(false);
    for (const id of ['fmd', 'galene']) expect(discoverEntries(setup, 'en', { view: 'pilots' }).map(e => e.id)).not.toContain(id);
    expect(discoverEntries(setup, 'en', { view: 'accounts' }).map(e => e.id)).toEqual(expect.arrayContaining(['fmd', 'galene', 'rallly', 'mumble']));
    expect(allEntries(setup, 'en').map(e => e.id)).not.toContain('uptime-kuma');
    expect(entryLaunch(catalogEntry('fmd')!, 'en', setup)).not.toBeNull();
    expect(entryLaunch(catalogEntry('galene')!, 'en', setup)?.href).toBe('https://meetings.example/group/community/');
    expect(discoverEntries(setup, 'es', { view: 'public', query: 'reunion' }).map(e => e.id)).toEqual(['pollaris']);
    expect(discoverEntries(setup, 'es', { query: 'reunion' }).map(e => e.id).sort()).toEqual(['galene', 'pollaris', 'rallly']);
  });
});
