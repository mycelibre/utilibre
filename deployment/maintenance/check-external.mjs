// Fixed public destinations, native TLS verification, no browser/user activity.
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {checkService,publicRequestFor,services} from '../community/release-probes.mjs';
// Fixed routes on shared hosts need their own response markers. A working
// homepage cannot establish that the corresponding application was served.
const tools = [
 ['one-file-core',/The One File/i], ['tiddlywiki',/TiddlyWiki/i],
 ['moocup',/Moocup/i], ['rustpad',/Rustpad/i], ['autoredact',/AutoRedact/i],
 ['gravity',/GRAVITY/], ['knit',/Knitting Pattern Viewer/i], ['newton',/NewTon DC/i],
 ['kokoro-web',/Kokoro Web/i], ['link-cleaner',/URL Parameter Cleaner/i],
 ['moodist',/Moodist/i], ['sketchforge',/SketchForge/i], ['chartdb',/ChartDB/i],
 ['drawdb',/drawDB/i], ['bookbinder',/Bookbinder/i],
];
export const applicationTargets = [
 ...tools.map(([id,marker])=>[id,'https://tools.utilibre.org/apps/'+id+'/',marker]),
 ['omnitools','https://tools.utilibre.org/',/OmniTools/i],
 ['calino','https://calendar.utilibre.org/',/Calino/i],
 ['radicale','https://calendar.utilibre.org/dav/.web/',/Radicale Web Interface/i],
 ['opentimestamps-en','https://utilibre.org/ots/en.html',/Verify a timestamp/],
 ['opentimestamps-es','https://utilibre.org/ots/es.html',/Verificar un sello de tiempo/],
 // The same C2PA shell selects the language in the browser after loading.
 ...['en','es'].map(lang=>['c2pa-'+lang,'https://utilibre.org/credentials/?lang='+lang,/Content Credentials/]),
];
export const targets=[
 ['portal-en','https://utilibre.org/en/',/Utilibre/],
 ['portal-es','https://utilibre.org/es/',/Utilibre/],
 ['sitemap','https://utilibre.org/sitemap.xml',/<(?:sitemapindex|urlset)[\s>]/],
 ['pdf','https://pdf.utilibre.org/',/BentoPDF/i],
 ['qr','https://qrtools.utilibre.org/?lang=en',/QR/],
 ['transfer','https://drop.utilibre.org/',/PairDrop/],
 ['search-health','https://search.utilibre.org/healthz',/OK/i],
 ['identity','https://auth.utilibre.org/',/authentik/i],
 ['livecodes','https://html.utilibre.org/healthz',/^ok\s*$/i],
];
export function validEntry(response,text,marker){
 const title=text.match(/<title(?:\s[^>]*)?>([^<]*)<\/title>/i)?.[1];
 return !!title && /^text\/html(?:;|$)/i.test(response.headers.get('content-type')||'') &&
   validResponse(response,title,marker);
}
export function validResponse(response,text,pattern){return response.status===200&&pattern.test(text);}
export async function probe([id,url,pattern],request=fetch,accept=validResponse){
 for(let attempt=1;attempt<=2;attempt++){
  try{
   const response=await request(url,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'user-agent':'Utilibre-synthetic-availability/1.0'}});
   // Only a fixed Authentik login redirect is valid; never follow arbitrary locations.
   if(id==='identity'&&[302,303].includes(response.status)){
    const to=new URL(response.headers.get('location'),url);
    if(to.origin===new URL(url).origin&&['/if/flow/default-authentication-flow/','/flows/-/default/authentication/'].includes(to.pathname)){await response.body?.cancel();return {id,status:'passed',check:'TLS and native login redirect'};}
   }
   let size=0,text='';
   for await(const chunk of response.body||[]){size+=chunk.length;if(size>1024**2)throw Error('Response bound');text+=Buffer.from(chunk).toString();}
   if(accept(response,text,pattern))return {id,status:'passed',check:'TLS, HTTP and expected response marker'};
  }catch{/* Do not log response bodies, connection identifiers or arbitrary errors. */}
  if(attempt===1)await delay(1500);
 }
 return {id,status:'failed',check:'TLS/HTTP/content check; inspect independently'};
}
export async function probeEditor(service,request=publicRequestFor(service),retryDelay=delay){
 for(let attempt=0;;attempt++){
  const checks=await checkService(service,request);
  const failed=Object.keys(checks).filter(key=>checks[key]!=='ok');
  if(!failed.length)return {id:service.id,status:'passed',checks};
  if(attempt===1)return {id:service.id,status:'failed',checks};
  await retryDelay(1500);
 }
}
// Limit concurrency so the two-attempt timeout fits the existing workflow.
export async function checkApplications(request=fetch){
 const results=[];
 for(let i=0;i<applicationTargets.length;i+=4){
  const batch=applicationTargets.slice(i,i+4);
  results.push(...await Promise.all(batch.map(t=>probe(t,request,validEntry))));
 }
 return results;
}
export async function run(){
 const [basic,apps]=await Promise.all([
  (async()=>{const rows=[];for(const target of targets)rows.push(await probe(target));return rows;})(),
  checkApplications(),
 ]);
 const results=[...basic,...apps];
 results.push(...await Promise.all(services.map(service=>probeEditor(service))));
 if(process.env.UTILIBRE_ALERT_DRILL==='true')results.push({id:'synthetic-alert-drill',status:'failed',check:'Deliberately failed notification drill; not a production outage'});
 const report={date:new Date().toISOString(),environment:process.env.GITHUB_ACTIONS?'GitHub-hosted external runner':'local execution; not independent outage evidence',results,limitations:'Public entry-point checks, not authenticated tasks or uptime history. No visitor requests or content collected.'};
 console.log(JSON.stringify(report,null,2));
 if(results.some(x=>x.status!=='passed'))process.exitCode=1;
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run();
