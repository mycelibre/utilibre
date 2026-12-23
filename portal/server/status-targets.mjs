// Operator-configured probes only. Public checks are restricted to these exact
// application URLs; never accept arbitrary Internet destinations or redirects.
// Server only. Changes require separate destination review.
const privateRoots = new Map([
  ['chitchatter', 'http://@bind:3200/healthz'],
  ['gathio', 'http://@bind:3198/'],
  ['razzia', 'http://@bind:3199/'],
  ['chhoto', 'http://@bind:3208/healthz'],
  ['unfurl', 'http://@bind:3209/'],
  ['13ft', 'http://@bind:3207/'],
  ['calino', 'http://@bind:3197/healthz'],
  ['radicale', 'http://@bind:3197/dav/.web/'],
  ['spliit', 'http://@bind:3190/api/health/readiness'],
  ['wishlist', 'http://@bind:3193/login'],
  ['kitchenowl', 'http://@bind:3202/api/health/8M4F88S8ooi4sMbLBfkkV7ctWwgibW6V'],
  ['opengist', 'http://@bind:3191/healthcheck'],
  ['linkding', 'http://@bind:3194/health'],
  ['vikunja', 'http://@bind:3195/api/v1/info'],
  ['bytestash', 'http://@bind:3204/api/auth/config'],
  ['openresume', 'http://@bind:3205/resume-builder'],
  ['searxng', 'http://searxng:8080/healthz'],
  ['redlib', 'http://redlib:8080/settings'],
  ['freshrss', 'http://@bind:3106/i/'],
  ['privatebin', 'http://@bind:3108/'],
  ['bentopdf', 'http://@bind:3101/'],
  ['vert', 'http://@bind:3102/'],
  ['omnitools', 'http://@bind:3103/'],
  ['ittools', 'http://@bind:3109/'],
  ['hatsh', 'http://@bind:3110/'],
  ['drawio', 'http://@bind:3111/'],
  ['miniqr', 'http://@bind:3112/'],
  ['rssbridge', 'http://@bind:3120/'],
  ['ntfy', 'http://@bind:3121/v1/health'],
  ['yopass', 'http://@bind:3122/'],
  ['pairdrop', 'http://@bind:3124/'],
  ['uptime-kuma', 'http://@bind:3125/api/status-page/utilibre'],
  ['jupyterlite', 'http://@bind:3133/lab/index.html'],
  ['wakapi', 'http://@bind:3136/'],
  ['reactive-resume', 'http://@bind:3130/'],
  ['penpot', 'http://@bind:3131/'],
  ['actual', 'http://@bind:3132/'],
  ['rallly', 'http://@bind:3123/'],
  ['priviblur', 'http://@bind:3139/'],
  ['mezzo', 'http://@bind:3140/'],
  ['fmd', 'http://@bind:3141/'],
  ['pollaris', 'http://@bind:3149/'],
  ['binternet', 'http://@bind:3150/'],
  ['gothub', 'http://@bind:3148/'],
  ['translite', 'http://@bind:3152/'],
  ['biblioreads', 'http://@bind:3151/'],
  ['fourget', 'http://@bind:3145/'],
  ['anonymousoverflow', 'http://@bind:3147/'],
  ['safetwitch', 'http://@bind:3146/'],
  ['kittygram', 'http://@bind:3154/'],
  ['qr-offline', 'http://@bind:3155/'],
  ['degoog', 'http://@bind:3156/'],
  ['lrclib', 'http://@bind:3142/healthz'],
  ['cryptpad', 'http://@bind:3173/'],
  ['liberaforms', 'http://@bind:3176/'],
  ['galene', 'http://@bind:3178/'],
  ['mumble', 'http://@bind:3125/api/status-page/heartbeat/utilibre'],
]);
const publicRoots = new Map([
  ['texlyre', 'https://latex.utilibre.org/'],
  ['wikimore', 'https://wikimore.utilibre.org/healthz'],
  ['freetar', 'https://tabs.utilibre.org/healthz'],
  ['structables', 'https://structables.utilibre.org/healthz'],
  ['livecodes', 'https://html.utilibre.org/healthz'],
  ['grist', 'https://grist.utilibre.org/healthz'],
  ['candlr', 'https://candlr.utilibre.org/login'],
  ['bookplate', 'https://bookplate.utilibre.org/login'],
  ['openreel', 'https://openreel.utilibre.org/'],
  ['openplan3d', 'https://floorplan.utilibre.org/'],
  ['blockbench', 'https://blockbench.utilibre.org/'],
  ['glyphr', 'https://glyphr.utilibre.org/'],
  ['graphite', 'https://graphite.utilibre.org/'],
  ['jscad', 'https://jscad.utilibre.org/'],
  ['grid', 'https://grid.utilibre.org/kiri/'],
  ['fossflow', 'https://fossflow.utilibre.org/'],
  ['vvveb', 'https://vvveb.utilibre.org/'],
  ['librespeed', 'https://speed.utilibre.org/healthz'],
  ['wallabag', 'https://wallabag.utilibre.org/login'],
  ['family-chess', 'https://chess.utilibre.org/'],
  ['donetick', 'https://chores.utilibre.org/'],
  ['beaverhabits', 'https://habits.utilibre.org/login'],
  ['projects', 'https://projects.utilibre.org/'],
  ['trip', 'https://trip.utilibre.org/'],
  ['kokoro-web', 'https://tools.utilibre.org/apps/kokoro-web/'],
  ['knit', 'https://tools.utilibre.org/apps/knit/'],
  ['newton', 'https://tools.utilibre.org/apps/newton/'],

  ['rustpad', 'https://tools.utilibre.org/apps/rustpad/'],
  ['autoredact', 'https://tools.utilibre.org/apps/autoredact/'],
  ['gravity', 'https://tools.utilibre.org/apps/gravity/'],

  ['one-file-core', 'https://tools.utilibre.org/apps/one-file-core/'],
  ['tiddlywiki', 'https://tools.utilibre.org/apps/tiddlywiki/'],
  ['moocup', 'https://tools.utilibre.org/apps/moocup/'],

  ['newsletters', 'https://newsletters.utilibre.org/'],
  ['addy', 'https://aliases.utilibre.org/login'],
  ['link-cleaner', 'https://tools.utilibre.org/apps/link-cleaner/'],
  ['moodist', 'https://tools.utilibre.org/apps/moodist/'],
  ['sketchforge', 'https://tools.utilibre.org/apps/sketchforge/'],
  ['chartdb', 'https://tools.utilibre.org/apps/chartdb/'],

  ['drawdb', 'https://tools.utilibre.org/apps/drawdb/'],
  ['bookbinder', 'https://tools.utilibre.org/apps/bookbinder/'],
  ['zip-manager', 'https://zip.utilibre.org/'],
  ['rawgraphs', 'https://charts.utilibre.org/'],
  ['audiomass', 'https://audio.utilibre.org/'],
  ['minipaint', 'https://paint.utilibre.org/'],
  ['excalidraw', 'https://whiteboard.utilibre.org/'],
  ['svgedit', 'https://svg.utilibre.org/'],
  ['cyberchef', 'https://cyberchef.utilibre.org/'],
  ['image-scrubber', 'https://scrub.utilibre.org/'],
  ['markmap', 'https://mindmap.utilibre.org/'],
  ['wbo', 'https://collab.utilibre.org/'],
  ['mapshaper', 'https://maps.utilibre.org/'],
  ['numbat', 'https://calc.utilibre.org/'],
  ['super-productivity', 'https://plan.utilibre.org/'],
]);

// Check the operator's targets in small groups so a status refresh does not
// start every DNS lookup and TLS connection at once. Keep catalog order.
export async function checkStatusTargets(targets, check, budget = 22000) {
  const results = targets.map(({ id }) => ({ id, status: 'unknown' }));
  const batch = new globalThis.AbortController();
  const { signal } = batch;
  let next = 0;
  let timer;
  const deadline = new Promise(resolve => {
    timer = globalThis.setTimeout(() => { batch.abort(); resolve(); }, budget);
  });
  const workers = Array.from({ length: Math.min(6, targets.length) }, async () => {
    while (!signal.aborted && next < targets.length) {
      const index = next++;
      try {
        const result = await check(targets[index], signal);
        if (!signal.aborted) results[index] = result;
      } catch { /* Leave unmeasured entries unknown. */ }
    }
  });
  try { await Promise.race([Promise.all(workers), deadline]); }
  finally { globalThis.clearTimeout(timer); }
  return results;
}

export function redlibBrowsingStatus(receipt, now = Date.now()) {
  const checkedAt = Date.parse(receipt?.checkedAt);
  if (!Number.isFinite(checkedAt) || checkedAt > now || now - checkedAt > 36 * 3600000) return 'unknown';
  return ['operational', 'unavailable'].includes(receipt.status) ? receipt.status : 'unknown';
}

export function parseStatusServices(value, privateBindIp) {
  const ids = value.split(',').map(entry => entry.split('=')[0].trim());
  return value.split(',').map((entry) => entry.trim()).filter(Boolean).flatMap((entry) => {
    const separator = entry.indexOf('=');
    if (separator < 1) return [];
    const id = entry.slice(0, separator).trim();
    try {
      const url = new URL(entry.slice(separator + 1).trim());
      if (!/^[a-z0-9-]+$/i.test(id) || url.hash || url.username || url.password) return [];
      // Mumble has no HTTP health endpoint and public UDP pings are disabled.
      // Read only its existing native Kuma observation through this fixed API.
      if (id === 'mumble' && (!privateBindIp || url.href !== `http://${privateBindIp}:3125/api/status-page/heartbeat/utilibre`)) return [];
      if (ids.indexOf(id) !== ids.lastIndexOf(id) || entry.slice(separator + 1).trim() !== url.href) return [];
      const approved = privateRoots.get(id);
      const privateHttpTarget = (approved && (!approved.includes('@bind') || privateBindIp)
        && approved.replace('@bind', privateBindIp) === url.href)
        || (id === 'redlib' && privateBindIp && url.href === 'http://' + privateBindIp + ':3002/settings');
      const publicHttpsTarget = publicRoots.get(id) === url.href;
      if (!privateHttpTarget && !publicHttpsTarget) return [];
      return [{ id, url, require2xx: publicHttpsTarget }];
    } catch { return []; }
  });
}

export function mumbleStatusFromKuma(page, heartbeat, now = Date.now()) {
  const unknown = { status: 'unknown', check: 'tcp-listener' };
  if (!Array.isArray(page?.publicGroupList)) return unknown;
  const monitors = page.publicGroupList.flatMap(group => Array.isArray(group?.monitorList) ? group.monitorList : [])
    .filter(monitor => monitor?.name === 'Mumble · private TCP listener' && monitor.type === 'port');
  if (monitors.length !== 1 || !Number.isInteger(monitors[0].id) || monitors[0].id < 1) return unknown;
  const history = heartbeat?.heartbeatList?.[monitors[0].id];
  const latest = Array.isArray(history) ? history.at(-1) : null;
  if (!latest || typeof latest.time !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{3})?$/.test(latest.time)) return unknown;
  // Installed Kuma writes R.isoDateTimeMillis(dayjs.utc()) and exposes it
  // unchanged. Never interpret its zone-less SQL timestamp in the portal TZ.
  const iso = latest.time.replace(' ', 'T') + (latest.time.includes('.') ? 'Z' : '.000Z');
  const checkedAt = Date.parse(iso);
  if (!Number.isFinite(checkedAt) || new Date(checkedAt).toISOString() !== iso
    || checkedAt > now || now - checkedAt > 10 * 60 * 1000) return unknown;
  const states = ['unavailable', 'operational', 'degraded', 'maintenance'];
  if (!Number.isInteger(latest.status) || !states[latest.status]) return unknown;
  return { status: states[latest.status], check: 'tcp-listener', checkedAt: iso };
}
