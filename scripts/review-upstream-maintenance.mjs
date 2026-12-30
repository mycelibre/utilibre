// Read-only maintenance inventory from the existing catalogue. No app upgrades,
// visitor requests, dependency installs, source execution or database access.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createReadStream,readFileSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {reviewedFossProviders,yopassWeb} from '../portal/src/catalog/upstreams.ts';
const exec=promisify(execFile);
async function hashFile(path){
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(path))hash.update(chunk);
 return hash.digest('hex');
}
export const runtimeEvidenceFormat='{"Name":{{json .Name}},"Image":{{json .Image}},"State":{"Running":{{json .State.Running}}}}';
const advisoryReviews=JSON.parse(readFileSync(new URL('../deployment/maintenance/advisory-reviews.json',import.meta.url),'utf8'));
const operationalProviders=JSON.parse(readFileSync(new URL('../deployment/maintenance/operational-providers.json',import.meta.url),'utf8'));
// A version match can invalidate a clearance, never grant one. Recognize
// only bounded, numeric release intervals. Leave package-specific analysis,
// backports and conditional mitigations to their own reviewed evidence.
function includesRelease(version,range){
 if(!/^v?\d+\.\d+\.\d+$/.test(version)||typeof range!=='string')return null;
 const terms=range.split(',').map(term=>term.trim().match(/^(<=?|>=?|=)\s*(\d+\.\d+\.\d+)$/));
 if(terms.some(t=>!t)||!terms.some(t=>['<','<=','='].includes(t[1])))return null;
 return terms.every(t=>{
  const order=releaseComparison(version,t[2]);
  if(order==='same-version')return t[1].includes('=');
  if(order==='newer-release')return t[1].startsWith('<');
  return order==='catalogue-ahead'&&t[1].startsWith('>');
 });
}
function recordedRelease(installed){
 return typeof installed==='string'?installed.match(/^v?(\d+\.\d+(?:\.\d+)?)(-p\d+|-python-security-\d{8})?(?:$| · | \+ )/):null;
}
// Only deployment-specific decisions can stand independently of a release number.
const deploymentDecisions=new Set(['mitigated','component-not-deployed','deployment-mitigated',
 'not-affected-in-reviewed-configuration','mitigated-on-reviewed-deployment','fixed-in-deployment']);
// Bind a human-reviewed comparison to the exact Go pseudo-version in
// the advisory. The comparison itself is reviewed outside this matcher.
function matchesReviewedFix(candidate,decision,item){
 const fix=decision.reviewedFix;
 const repo='https://'+item.package;
 const source=candidate.reviewedSourceUrl;
 if(!fix||decision.basisVersion!==candidate.version||!source?.startsWith(repo+'/tree/')||
    decision.source!==repo+'/security/advisories/'+decision.id||
    typeof fix.commit!=='string'||!/^[a-f0-9]{40}$/.test(fix.commit)||
    typeof fix.committedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(fix.committedAt)||
    !Number.isFinite(Date.parse(fix.committedAt))||
    new Date(fix.committedAt).toISOString()!==fix.committedAt.slice(0,-1)+'.000Z')return false;
 const revision=source.slice((repo+'/tree/').length);
 const version='0.0.0-'+fix.committedAt.replace(/\D/g,'')+'-'+fix.commit.slice(0,12);
 return /^[a-f0-9]{40}$/.test(revision)&&item.patched===version&&item.range==='< '+version&&
  fix.comparison===repo+'/compare/'+fix.commit+'...'+revision&&
  ['same-version','catalogue-ahead'].includes(releaseComparison(candidate.version,fix.release));
}
function compatibleBasis(candidate,decision,versionPackage,context){
 // A copied decision retains the version on which it was established.
 if(Object.hasOwn(decision,'basisVersion')&&
    (typeof decision.basisVersion!=='string'||!decision.basisVersion.trim()||decision.basisVersion!==candidate.version))return false;
 if(Object.hasOwn(candidate,'reviewedSourceUrl')&&
    (typeof candidate.reviewedSourceUrl!=='string'||!candidate.reviewedSourceUrl||candidate.reviewedSourceUrl!==context?.reviewedSourceUrl))return false;
 if(Object.hasOwn(candidate,'web')&&(!candidate.web?.version||!candidate.web.archive||
    candidate.web.version!==context?.web?.version||candidate.web.archive!==context?.web?.archive))return false;
 if(deploymentDecisions.has(decision.disposition))return true;
 // An image can appear in several historical reviews under different
 // upstream releases. Compare each version claim before selecting a match.
 // The catalogue is a cross-check, never a substitute for runtime evidence.
 const reviewed=recordedRelease(candidate.version);
 const installed=recordedRelease(context?.installed);
 if(installed&&reviewed){
  if(installed[1]!==reviewed[1])return false;
  if(installed[2]&&reviewed[2]&&installed[2]!==reviewed[2])return false;
 }else if(versionPackage!==undefined)return false;
 // The release number of a service cannot stand in for all its libraries.
 if(versionPackage===undefined)return true;
 if(typeof versionPackage!=='string'||!versionPackage.trim()||!Array.isArray(decision.affected))return false;
 if(!decision.affected.length||!reviewed||reviewed[1].split('.').length!==3)return false;
 return decision.affected.every(item=>{
  if(typeof item?.package!=='string')return false;
  if(item.package!==versionPackage)return true;
  const affected=includesRelease(reviewed[1],item.range);
  if(affected!==null)return !affected;
  // An unknown range cannot support a version-only exclusion. A separately
  // documented patch review can cover an open-ended range on this exact build.
  return decision.disposition==='fixed-at-reviewed-version'&&
   typeof decision.source==='string'&&decision.source.trim().length>0&&
   typeof decision.reason==='string'&&decision.reason.trim().length>0&&
   (Object.hasOwn(decision,'reviewedFix')?matchesReviewedFix(candidate,decision,item):
    ['same-version','catalogue-ahead'].includes(releaseComparison(reviewed[1],item.patched)));
 });
}
export function partitionReviewed(advisories,review,live,files={},context){
 const needsReview=[],reviewed=[];
 // Exact runtime identities and advisory revision/range must all still match.
 // Missing access, stopped containers, a new image or edited advisory reopens it.
 const matching=review?[...(review.additionalReviews||[]),review].filter(candidate=>
  Object.keys(candidate.containers||{}).length+Object.keys(candidate.files||{}).length>0
  &&Object.entries(candidate.containers||{}).every(([name,image])=>{
   const matches=live.filter(x=>x.Name===name);
   return matches.length===1&&matches[0].Image===image&&matches[0].State?.Running===true;
  })
  &&Object.entries(candidate.files||{}).every(([name,hash])=>files[name]===hash)):[];
 const decisions=matching.flatMap(candidate=>candidate.advisories
  .filter(decision=>compatibleBasis(candidate,decision,review.versionPackage,context))
  .map(decision=>({candidate,decision})));
 for(const advisory of advisories){
  const found=decisions.find(({decision})=>decision.id===advisory.id&&decision.updated===advisory.updated&&JSON.stringify(decision.affected)===JSON.stringify(advisory.affected));
  if(found){
   const {candidate,decision}=found;
   reviewed.push({...advisory,disposition:decision.disposition||'not-affected-at-reviewed-version',version:candidate.version,reviewedAt:candidate.reviewedAt,reason:decision.reason,evidence:decision.source});
  }
  else needsReview.push(advisory);
 }
 return {needsReview,reviewed};
}
export function repository(source){
 const u=new URL(source);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)throw Error('Invalid source origin');
 const path=u.pathname.replace(/\/$/,'').replace(/\.git$/,'');
 if(!/^\/[\w.-]+\/[\w.-]+$/.test(path))throw Error('Review repository path');
 return {host:u.hostname,path,clone:u.origin+path+'.git'};
}
export function reviewedRef(url){
 const u=new URL(url);return decodeURIComponent(u.pathname.split(/\/(?:-\/)?tree\/|\/src\/(?:commit|tag|branch)\//)[1]||'');
}
export function recentAdvisories(rows,date){
 const since=Date.parse(date+'T00:00:00Z');
 return rows.filter(a=>a.published_at&&(Date.parse(a.published_at)>since||Date.parse(a.updated_at)>since)&&!a.withdrawn_at)
 .map(a=>({id:a.ghsa_id,severity:a.severity,url:a.html_url,published:a.published_at,
 updated:a.updated_at||a.published_at,
 affected:(a.vulnerabilities||[]).map(v=>({package:v.package?.name,range:v.vulnerable_version_range,patched:v.patched_versions}))}));
}
export function mergeAdvisoryPages(pages){
 if(!Array.isArray(pages)||!pages.length||!pages.every(Array.isArray))throw Error('Invalid advisory response');
 const byId=new Map();
 for(const row of pages.flat()){
  if(typeof row?.ghsa_id!=='string')throw Error('Missing advisory identity');
  const previous=byId.get(row.ghsa_id);
  if(!previous||Date.parse(row.updated_at||row.published_at)>Date.parse(previous.updated_at||previous.published_at))byId.set(row.ghsa_id,row);
 }
 return [...byId.values()];
}
// Compare only explicit stable numeric versions. Branches, commits and custom
// version strings require inspection; a different tag is not a newer release.
export function releaseComparison(installed,tag){
 const recorded=recordedRelease(installed);
 const published=typeof tag==='string'?tag.match(/^(?:[vV]\.?|version\/)?(\d+\.\d+(?:\.\d+)?)$/):null;
 const a=recorded?.[1].split('.').map(Number),b=published?.[1].split('.').map(Number);if(!a||!b)return 'unverified';
 for(let i=0;i<3;i++){if((b[i]||0)>(a[i]||0))return 'newer-release';if((b[i]||0)<(a[i]||0))return 'catalogue-ahead';}
 return 'same-version';
}
export function selectStableRelease(rows,line){
 if(line!==undefined&&!/^\d+(?:\.\d+)?\.$/.test(line))throw Error('Invalid release line');
 return rows.filter(x=>!x.prerelease&&!x.draft&&/^v?\d+\.\d+\.\d+$/.test(x.tag_name)&&(!line||x.tag_name.replace(/^v/,'').startsWith(line)))
  .sort((a,b)=>a.tag_name.replace(/^v/,'').localeCompare(b.tag_name.replace(/^v/,''),undefined,{numeric:true})).at(-1);
}
export function parseRuntimeVersion(output){
 const value=output.trim().split('\n')[0].match(/^(?:v|Python |restic |Version: |gh version )(\d+\.\d+\.\d+)(?:\+utilibre\d+)?(?:\s|$)/)?.[1];
 if(!value)throw Error('Unrecognized host runtime version');return value;
}
const hostCommands={
 'github-cli-host':['/usr/bin/gh',['--version']],
 'node-host':['/root/.nvm/versions/node/v24.22.3/bin/node',['--version']],
 'python-host':['/usr/bin/python3.13',['--version']],
 'trivy-host':['/opt/utilibre/maintenance/bin/trivy',['--version']],
 'restic-host':['/opt/utilibre/maintenance/bin/restic',['version']],
};
async function gh(path,options=[]){
 const {stdout}=await exec('gh',['api','--hostname','github.com',...options,path],{timeout:25000,maxBuffer:4*1024**2,env:{...process.env,GH_TELEMETRY:'disabled'}});return JSON.parse(stdout);
}
export async function inspectProvider(id,p){
 if(id==='searxng'||id==='privatebin'){
  try{
   const live=JSON.parse(readFileSync('/opt/utilibre/update-public/'+id+'.json','utf8'));
   if(!/^[a-f0-9]{40}$/.test(live.revision)||typeof live.version!=='string')throw Error('Invalid deployment record');
   p={...p,installedVersion:live.version,reviewedSourceUrl:(id==='searxng'?'https://github.com/searxng/searxng/tree/':'https://github.com/PrivateBin/PrivateBin/tree/')+live.revision};
  }catch{/* Retain the catalogue reference; it is not a runtime assertion. */}
 }
 const result={id,project:p.project,installed:p.installedVersion,source:p.reviewedSourceUrl,reviewedOn:p.reviewedOn,runbook:p.reviewDocument,mode:id==='searxng'?'existing-guarded-updater':id==='redlib'?'guarded-reviewed-artifact-updater':id==='privatebin'?'guarded-stable-patch-updater':'review-before-update'};
 try{
  if(Object.hasOwn(hostCommands,id)){
   const [program,args]=hostCommands[id];
   const {stdout}=await exec(program,args,{timeout:10000,maxBuffer:16384,env:{PATH:'/usr/bin:/bin',GH_TELEMETRY:'disabled',TRIVY_DISABLE_TELEMETRY:'true',TRIVY_SKIP_VERSION_CHECK:'true'}});
   result.installed=parseRuntimeVersion(stdout);result.runtimeEvidence={path:program,sha256:await hashFile(program)};
   if(id==='github-cli-host'){
    const {stdout:telemetry}=await exec(program,['config','get','telemetry'],{timeout:10000,maxBuffer:1024,env:{PATH:'/usr/bin:/bin',HOME:'/root',GH_TELEMETRY:'disabled'}});
    if(telemetry.trim()!=='disabled')throw Error('Host CLI telemetry configuration does not satisfy the disabled policy');
    result.privacy={usageTelemetry:'disabled',environmentOverride:'disabled'};
   }
  }
  const r=repository(p.sourceUrl),ref=reviewedRef(p.reviewedSourceUrl);
  if(r.host==='github.com'){
   const base='repos'+r.path;
   const releases=await gh(base+'/releases?per_page='+(p.releaseLine?'100':'10'));
   let latest=p.releaseLine?selectStableRelease(releases,p.releaseLine):releases.find(x=>!x.prerelease&&!x.draft);
   if(p.releaseSource==='git-tags'){
    if(!/^\d+\.\d+\.$/.test(p.releaseLine||''))throw Error('Invalid tag release line');
    const {stdout}=await exec('git',['ls-remote','--tags','--refs',r.clone,'refs/tags/v'+p.releaseLine+'*'],{timeout:25000,maxBuffer:65536,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
    latest=selectStableRelease(stdout.trim().split('\n').map(row=>({tag_name:row.split('\t')[1]?.replace('refs/tags/','')})),p.releaseLine);
    if(latest)latest={...latest,html_url:p.sourceUrl+'/releases/tag/'+latest.tag_name,published_at:null};
    result.releaseEvidence='Stable upstream Git tags; publication date unavailable';
   }
   result.release=latest?{tag:latest.tag_name,url:latest.html_url,published:latest.published_at}:null;
   result.releaseComparison=latest?releaseComparison(result.installed,latest.tag_name):'no-stable-release';
   if(p.releaseLine){result.releaseLine=p.releaseLine;if(!latest)throw Error('No supported-line release found');}
   const commits=await gh(base+'/commits?per_page=1');
   result.defaultBranchHead=commits[0]?.sha||null;
   result.branchChanged=/^[a-f0-9]{40}$/i.test(ref)?ref!==result.defaultBranchHead:null;
   // Published repository advisories only, not private drafts or dependency SBOM analysis.
   try{
    // Repository advisories use cursors in Link headers. Let gh follow them.
    const all=mergeAdvisoryPages(await gh(base+'/security-advisories?state=published&per_page=100',['--paginate','--slurp']));
    let live=[],files={};const review=advisoryReviews[id];
    if(review){
     const bindings=[review,...(review.additionalReviews||[])];
     const names=[...new Set(bindings.flatMap(x=>Object.keys(x.containers||{})))];
     if(names.length)try{
      const {stdout}=await exec('docker',['inspect','--format',runtimeEvidenceFormat,...names.map(x=>x.slice(1))],{timeout:10000,maxBuffer:1024**2});
      live=stdout.trim().split('\n').map(line=>JSON.parse(line));
     }catch{/* Read remaining roles individually if a retained role no longer exists. */
      for(const name of names)try{
       const {stdout}=await exec('docker',['inspect','--format',runtimeEvidenceFormat,name.slice(1)],{timeout:10000,maxBuffer:1024**2});
       live.push(JSON.parse(stdout));
      }catch{/* Missing runtime evidence leaves this binding open. */}
     }
     // Reviewed host executables or mounted code only; never persist their bytes.
     for(const file of new Set(bindings.flatMap(x=>Object.keys(x.files||{}))))try{
      files[file]=await hashFile(file);
     }catch{/* Missing file evidence leaves this binding open. */}
    }
    // A catalogue content-review date is not an advisory disposition. Older
    // notices require the same exact-version evidence as newly edited notices.
    const history=recentAdvisories(all,'1970-01-01');
    result.advisories={coverage:'repository-published',examined:all.length,...partitionReviewed(history,review,live,files,{
     installed:result.installed,reviewedSourceUrl:p.reviewedSourceUrl,web:id==='yopass'?yopassWeb:undefined
    }),publishedHistory:history};
   }catch{result.advisories={coverage:'unavailable',needsReview:[]};}
  }else{
   const {stdout}=await exec('git',['ls-remote',r.clone,'HEAD'],{timeout:25000,maxBuffer:4096,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
   const head=stdout.match(/^([a-f0-9]{40})\s+HEAD/m)?.[1];if(!head)throw Error('Missing upstream head');
   result.defaultBranchHead=head;result.branchChanged=/^[a-f0-9]{40}$/i.test(ref)?head!==ref:null;
   result.advisories={coverage:'manual-primary-source-review',needsReview:[]};
  }
  result.status='checked';
 }catch{result.status='unavailable';result.note='Upstream lookup failed; not evidence that the installed version is current.';}
 return result;
}
export async function run(args=process.argv.slice(2)){
 if(args.some(a=>!a.startsWith('--only=')))throw Error('Supported option: --only=provider-id');
 const only=args.find(a=>a.startsWith('--only='))?.slice(7);
 const providers={...reviewedFossProviders,...operationalProviders};
 if(only&&!Object.hasOwn(providers,only))throw Error('Unknown provider');
 const selected=Object.entries(providers).filter(([id,p])=>p.reviewStatus==='deployed'&&(!only||id===only));
 const results=new Array(selected.length);let next=0;
 await Promise.all(Array.from({length:3},async()=>{while(next<selected.length){const i=next++;results[i]=await inspectProvider(...selected[i]);}}));
 const updateCandidates=results.filter(r=>r.releaseComparison==='newer-release').map(r=>({id:r.id,project:r.project,recordedVersion:r.installed,release:r.release,mode:r.mode,evidence:'Comparison with recorded version; verify current runtime and retained repairs before approval.'}));
 const report={date:new Date().toISOString(),scope:only||'deployed-catalogue-and-reviewed-companions',providers:results.length,updateCandidates,results,
 note:'A changed default branch is a review candidate, not a safe upgrade or proof of an overdue release. No advisories returned is not a security clearance. Dependency vulnerabilities require the release-specific lockfile/image review. No application changed.'};
 const dir='/var/lib/utilibre-maintenance';mkdirSync(dir,{recursive:true,mode:0o700});
 const name=only?'provider-'+only:'latest';
 writeFileSync(dir+'/'+name+'.tmp',JSON.stringify(report,null,2)+'\n',{mode:0o600});renameSync(dir+'/'+name+'.tmp',dir+'/'+name+'.json');
 console.log(JSON.stringify({providers:results.length,unavailable:results.filter(x=>x.status!=='checked').map(x=>x.id),advisoryReview:results.filter(x=>x.advisories?.needsReview?.length).map(x=>x.id),report:dir+'/'+name+'.json'}));
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run();
