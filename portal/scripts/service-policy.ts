// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Independent operator decisions. Keep probes, credentials and receipts out of the bundle.
import { checkDestinations, protectedRoutes } from './libredirect.ts';
import type { CatalogEntry } from '../src/catalog/catalog.ts';
import type { FossProviderId } from '../src/catalog/upstreams.ts';
import { guides, needsReview } from '../src/catalog/export-guides.ts';

type Scope = 'local' | 'configuration' | 'native' | 'core' | 'excluded' | 'withdrawn';
type Review = readonly [Scope, string, string, string, string];
export const reviewed: Record<FossProviderId, Review> = {
  '13ft': ['configuration','operational','public','server+external','probe'],
  'actual': ['native','operational','invite-required','server+upload','probe'],
  'addy': ['native','operational','closed-registration','server+external+upload','probe'],
  'anonymousoverflow': ['configuration','operational','public','server+proxy','probe'],
  'audiomass': ['local','operational','public','local','probe'],
  'autoredact': ['local','operational','public','local','probe'],
  'beaverhabits': ['native','operational','invite-required','server+upload','probe'],
  'bentopdf': ['local','operational','public','local','probe'],
  'biblioreads': ['configuration','operational','public','server+proxy+local','probe'],
  'binternet': ['configuration','operational','public','server+proxy','probe'],
  'blockbench': ['local','operational','public','local','probe'],
  'bookbinder': ['local','operational','public','local','probe'],
  'bookplate': ['native','operational','closed-registration','server+upload','probe'],
  'breezewiki': ['withdrawn','unavailable','public','server+proxy','exempt'],
  'bytestash': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'c2pa': ['local','bundled','public','local','exempt'],
  'calino': ['native','operational','invite-required','local+server+upload','probe'],
  'candlr': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'chartdb': ['local','operational','public','local','probe'],
  'chhoto': ['native','operational','public','server','probe'],
  'chitchatter': ['excluded','operational','public','local+server','probe'],
  'cryptpad': ['native','operational','public','server+upload','probe'],
  'cyberchef': ['local','operational','public','local','probe'],
  'degoog': ['configuration','operational','public','server+proxy','probe'],
  'donetick': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'drawdb': ['local','operational','public','local','probe'],
  'drawio': ['local','operational','public','local','probe'],
  'excalidraw': ['local','operational','public','local','probe'],
  'family-chess': ['excluded','operational','public','server','probe'],
  'fmd': ['native','operational','invite-required','server+upload','probe'],
  'fossflow': ['local','operational','public','local','probe'],
  'fourget': ['configuration','operational','public','server+proxy','probe'],
  'freetar': ['configuration','operational','public','server+proxy+external','probe'],
  'freshrss': ['core','operational','closed-registration','server+proxy','probe'],
  'galene': ['excluded','operational','invite-required','server','probe'],
  'gathio': ['native','operational','public','server+upload','probe'],
  'glyphr': ['local','operational','public','local','probe'],
  'gothub': ['configuration','operational','public','server+proxy','probe'],
  'graphite': ['local','operational','public','local','probe'],
  'gravity': ['local','operational','public','local','probe'],
  'grid': ['local','operational','public','local','probe'],
  'grist': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'hatsh': ['local','operational','public','local','probe'],
  'image-scrubber': ['local','operational','public','local','probe'],
  'ittools': ['local','operational','public','local','probe'],
  'jscad': ['local','operational','public','local','probe'],
  'jupyterlite': ['local','operational','public','local','probe'],
  'kitchenowl': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'kittygram': ['configuration','degraded','public','server+proxy','probe'],
  'knit': ['local','operational','public','local','probe'],
  'kokoro-web': ['local','operational','public','local','probe'],
  'liberaforms': ['native','operational','invite-required','server','probe'],
  'libremdb': ['configuration','maintenance','public','server+proxy','exempt'],
  'librespeed': ['configuration','operational','public','server','probe'],
  'link-cleaner': ['local','operational','public','local','probe'],
  'linkding': ['withdrawn','unavailable','closed-registration','server','exempt'],
  'livecodes': ['local','operational','public','local','probe'],
  'lrclib': ['configuration','operational','public','server+proxy','probe'],
  'mapshaper': ['local','operational','public','local','probe'],
  'markmap': ['local','operational','public','local','probe'],
  'mezzo': ['configuration','operational','public','server+proxy','probe'],
  'microstudio': ['withdrawn','not-deployed','public','server','exempt'],
  'minipaint': ['local','operational','public','local','probe'],
  'miniqr': ['local','operational','public','local','probe'],
  'moocup': ['local','operational','public','local','probe'],
  'moodist': ['local','operational','public','local','probe'],
  'mumble': ['configuration','degraded','password','server','probe'],
  'newsletters': ['native','operational','public','server+upload','probe'],
  'newton': ['local','operational','public','local','probe'],
  'ntfy': ['excluded','operational','public','server','probe'],
  'numbat': ['local','operational','public','local','probe'],
  'omnitools': ['local','operational','public','local','probe'],
  'one-file-core': ['local','operational','public','local','probe'],
  'opengist': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'openplan3d': ['local','operational','public','local','probe'],
  'openreel': ['local','operational','public','local','probe'],
  'openresume': ['local','operational','public','local','probe'],
  'opentimestamps': ['local','bundled','public','local+external','exempt'],
  'pairdrop': ['excluded','operational','public','local+server+external','probe'],
  'penpot': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'pollaris': ['native','operational','public','server','probe'],
  'privatebin': ['excluded','operational','public','local+server+upload','probe'],
  'priviblur': ['configuration','operational','public','server+proxy','probe'],
  'projects': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'qr-offline': ['local','operational','public','local','probe'],
  'radicale': ['native','operational','invite-required','server+upload','probe'],
  'rallly': ['native','operational','invite-required','server','probe'],
  'rawgraphs': ['local','operational','public','local','probe'],
  'razzia': ['native','operational','public','server+upload','probe'],
  'reactive-resume': ['withdrawn','unavailable','closed-registration','server+upload','exempt'],
  'redlib': ['configuration','operational','public','server+proxy','probe'],
  'rimgo': ['withdrawn','unavailable','public','server+proxy','exempt'],
  'rssbridge': ['configuration','operational','public','server+proxy','probe'],
  'rustpad': ['excluded','operational','public','server+upload','probe'],
  'safetwitch': ['configuration','operational','public','server+proxy','probe'],
  'searxng': ['configuration','operational','public','server+proxy','probe'],
  'sketchforge': ['local','operational','public','local','probe'],
  'spliit': ['native','operational','public','server','probe'],
  'structables': ['configuration','operational','public','server+proxy+external','probe'],
  'super-productivity': ['local','operational','public','local','probe'],
  'svgedit': ['local','operational','public','local','probe'],
  'texlyre': ['local','operational','public','local','probe'],
  'tiddlywiki': ['local','operational','public','local','probe'],
  'translite': ['configuration','operational','public','server+proxy','probe'],
  'trip': ['withdrawn','unavailable','closed-registration','server+external+upload','exempt'],
  'unfurl': ['configuration','operational','public','server+external','probe'],
  'uptime-kuma': ['configuration','operational','public','server','probe'],
  'vert': ['local','operational','public','local','probe'],
  'vikunja': ['native','operational','invite-required','server+upload','probe'],
  'vvveb': ['local','operational','public','local','probe'],
  'wakapi': ['withdrawn','unavailable','closed-registration','server','exempt'],
  'wallabag': ['native','operational','invite-required','server+upload','probe'],
  'wbo': ['excluded','operational','public','server','probe'],
  'whisper-web': ['local','pilot','public','local','exempt'],
  'wikimore': ['configuration','operational','public','server+proxy+external','probe'],
  'wishlist': ['native','operational','invite-required','server+upload','probe'],
  'yopass': ['excluded','operational','public','local+server','probe'],
  'zip-manager': ['local','operational','public','local','probe'],
};

const shortcuts: Record<string,string> = {
  'omni-background':'omnitools','omni-image-editor':'omnitools','omni-compress-image':'omnitools',
  'omni-trim-audio':'omnitools','omni-csv-json':'omnitools','omni-deduplicate':'omnitools',
  'private-router':'redlib'
};
const pending = [
  'liberaforms 4.11.1-p6 4.11.1',
  'cryptpad 2026.9.0 2026.10.1',
];
function same(a:string[],b:string[]){
  return [...a].sort().join('|')===[...b].sort().join('|');
}
export function checkInventory(entries:CatalogEntry[], declared:string[], operations:string, procedures=guides, policies=reviewed){
  checkDestinations(entries);
  for (const id of Object.keys(protectedRoutes) as Array<keyof typeof protectedRoutes>) {
    if (!policies[id] || policies[id][0] === 'withdrawn' || policies[id][4] !== 'probe' || !declared.includes(id)) {
      throw Error('LibRedirect service or probe removed: ' + id);
    }
  }
  const ids=Object.keys(policies);
  if(!same(entries.map(e=>e.id),[...ids,...Object.keys(shortcuts)])) throw Error('Unreviewed service or task');
  if(!operations.includes(entries.length+' entries for '+ids.length+' providers')) throw Error('Operations inventory mismatch');
  const services=entries.map(e=>{
    const provider=e.providerId;
    if((shortcuts[e.id]??e.id)!==provider || (e.serviceId&&e.serviceId!==provider))throw Error('Task ownership');
    const [backup,lifecycle,access,flow,probe]=policies[provider];
    const expected=['pilot','bundled'].includes(lifecycle)?'operational':lifecycle;
    if(!backup||!['exempt','probe'].includes(probe)||e.operationalStatus!==expected)throw Error('Lifecycle or backup policy '+e.id);
    if(!shortcuts[e.id]&&(access!==(e.accountAccess??(provider==='mumble'?'password':'public'))||
      flow!==e.labels.join('+')+(e.filesUploaded?'+upload':'')))throw Error('Access or processing changed '+e.id);
    for(const text of [e.retention,e.dataFlow,e.logging]) if(!text.en?.trim()||!text.es?.trim())throw Error('Missing language');
    const guide=procedures.find(g=>g.id===provider);
    return {entry:e.id,provider,backup,lifecycle,access,flow,probe:probe==='probe'?provider:null,
      exemption:probe==='exempt'?lifecycle:null, component:backup==='local'?'portal + upstream':'deployment + upstream',
      verification:['core','native'].includes(backup)?'functional restore':'task',
      exportAndDeletion:guide?.copy??e.retention};
  });
  if(!same(services.filter(x=>x.entry===x.provider&&x.probe).map(x=>x.entry),declared))throw Error('Probe references');
  const stale=[];
  if(!same(procedures.map(x=>x.id),'actual cryptpad fmd freshrss liberaforms penpot pollaris rallly reactive-resume wakapi'.split(' ')))throw Error('Export inventory');
  for(const g of procedures){
    const current=entries.find(x=>x.id===g.id)?.installedVersion.split(' ')[0];
    for(const l of ['en','es'] as const){
      const c=g.copy[l];
      if(!c?.steps.length||![c.checked,c.stored,c.scope,c.reopen,c.deletion,...c.steps].every(x=>x?.trim()))throw Error('Incomplete export guide');
    }
    if(!current||needsReview(g.version,current)) stale.push([g.id,g.version,current].join(' '));
  }
  if(!same(stale,pending))throw Error('Update export review decisions');
  return services;
}
