// Inventory *running* image IDs, not tags. Scan software, never mounted user data.
// Trivy performs local matching. Databases and, for a broken Docker export,
// the explicitly reviewed immutable official artifact below may be downloaded.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,readFile,writeFile,rename,copyFile,mkdtemp,rm,statfs} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {collectDeployedSandboxSources,denoLockPath} from './sandbox-inventory/collect.mjs';
import {sourceScanStatus} from './sandbox-inventory/source-scan-status.mjs';
import {scanRunningKernel} from './running-kernel.mjs';
const exec=promisify(execFile), root=fileURLToPath(new URL('../../',import.meta.url));
const directory='/var/lib/utilibre-maintenance', defaultCache='/var/cache/utilibre-security';
const binary='/opt/utilibre/maintenance/bin/trivy';
const env={...process.env,TRIVY_DISABLE_TELEMETRY:'true',TRIVY_SKIP_VERSION_CHECK:'true',GOMAXPROCS:'2',GOMEMLIMIT:'1GiB'};
const authentikDigest='sha256:ab9b4e8cc4ab3f8d1198d2db6aeea66bafea1963b3f2843589e0d163f97d9849';
// Historical xnet lock evidence is retained for the superseded-Go review. It
// is not a current build input: scanning it as one reopens 76 records that were
// already reviewed against the running, repaired artifacts.
export const historicalEvidencePrefix='deployment/maintenance/security-20261109/xnet-locks/';
export function trackedBuildInput(file){
 if(file.startsWith(historicalEvidencePrefix))return false;
 return /(^|\/)((?:security-)?package-lock\.json|(?:auth|linkding)-python-requirements\.txt|pnpm-lock\.yaml|yarn\.lock|composer\.lock|Cargo\.lock|go\.mod|go\.sum|poetry\.lock|uv\.lock)$/.test(file);
}
export function diskPreflight(space){
 const availableBytes=Number(space.bavail)*Number(space.bsize),requiredBytes=8*1024**3;
 if(!Number.isSafeInteger(availableBytes)||availableBytes<0)throw Error('Invalid filesystem capacity');
 return {availableBytes,requiredBytes,passed:availableBytes>=requiredBytes};
}
export function failureSummary(stage,preflight){
 // Never echo a command exception: it may contain operational credentials.
 if(stage==='disk-preflight'&&preflight?.passed===false)return `Security scan did not start: ${(preflight.availableBytes/1024**3).toFixed(2)} GiB free; ${preflight.requiredBytes/1024**3} GiB required. Previous findings remain unverified; no security clearance.`;
 return `Security scan failed during ${stage}; no security clearance. Consult this run's private diagnostic, if present.`;
}
// Ask Docker only for inventory fields; never load live credentials/mounts into
// a large child-process buffer or an exception's captured stdout.
export const inventoryFormat='{"Name":{{json .Name}},"Image":{{json .Image}},"Config":{"Image":{{json .Config.Image}}}}';
const productionNamePattern = '^/(utilibre-|public-utility-)';
const productionName = new RegExp(productionNamePattern);
export function scannerManifestName(file){
 const name=path.basename(file);
 if(/^(auth|linkding)-python-requirements\.txt$/.test(name))return 'requirements.txt';
 return name==='security-package-lock.json'?'package-lock.json':name;
}
export function registryFallback(item,allowNetwork=true){
 if(allowNetwork!==true)return null;
 // Docker's local OCI export of this exact image lacks its config blob. Do not
 // resolve a moving tag or infer another image is equivalent to the running one.
 const reviewed=[
  {digest:authentikDigest,repository:'ghcr.io/goauthentik/server',tag:'2026.8.3'},
  {digest:'sha256:967194b8f73a1251b2a566f91b457bc872c1bbaf343827a455ade760b9693bf6',repository:'ghcr.io/diygod/rsshub',tag:'2026-10-11'},
 ];
 const match=reviewed.find(r=>item.id===r.digest&&item.references.length&&item.references.every(x=>[r.repository+':'+r.tag,r.repository+'@'+r.digest,r.repository+':'+r.tag+'@'+r.digest].includes(x)));
 return match?match.repository+'@'+match.digest:null;
}
export function summarize(data){
 const counts={UNKNOWN:0,LOW:0,MEDIUM:0,HIGH:0,CRITICAL:0};
 const findings=[],goModules=[];let packages=0,osPackages=0;
 for(const result of data.Results||[]){
  packages+=(result.Packages||[]).length;
  // Keep embedded Go dependency identity even when today's DB has no advisory.
  // This inventories code artifacts, never mounted documents or user activity.
  if(result.Type==='gobinary')goModules.push({target:result.Target||null,packages:(result.Packages||[]).filter(p=>typeof p.Name==='string'&&typeof p.Version==='string').map(p=>({name:p.Name,version:p.Version})).sort((a,b)=>a.name.localeCompare(b.name)||a.version.localeCompare(b.version))});
  if(result.Class==='os-pkgs')osPackages+=(result.Packages||[]).length;
  for(const v of result.Vulnerabilities||[]){
   const severity=Object.hasOwn(counts,v.Severity)?v.Severity:'UNKNOWN';counts[severity]++;
   findings.push({id:v.VulnerabilityID,package:v.PkgName,installed:v.InstalledVersion,fixed:v.FixedVersion||null,severity,type:result.Type,target:result.Target,url:v.PrimaryURL||null});
  }
 }
 const family=data.Metadata?.OS?.Family||null;
 return {packages,counts,findings,goModules:goModules.sort((a,b)=>String(a.target).localeCompare(String(b.target))),eosl:data.Metadata?.OS?.EOSL===true,
  os:{family,name:data.Metadata?.OS?.Name||null,packages:osPackages,inventory:osPackages?'present':family?'missing':'not-detected'}};
}
export function imageScanStatus(result){return result.packages>0&&result.os?.inventory!=='missing'?'checked':'incomplete';}
export function imageInventory(rows){
 const map=new Map();
 for(const row of rows){
  if(!productionName.test(row.Name))continue;
  if(!/^sha256:[a-f0-9]{64}$/.test(row.Image))throw Error('Invalid image identifier');
  const item=map.get(row.Image)||{id:row.Image,containers:[],references:[]};
  item.containers.push(row.Name.slice(1));
  if(!item.references.includes(row.Config.Image))item.references.push(row.Config.Image);
  map.set(row.Image,item);
 }
 return [...map.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
async function command(program,args,timeout=600000){
 try{return (await exec(program,args,{cwd:root,env,timeout,maxBuffer:64*1024**2})).stdout;}
 catch(error){await writeFile(directory+'/security-last-error.log',String(error.stderr||error.message).slice(0,64000),{mode:0o600});throw Error('Bounded security-review command failed; private diagnostic retained.');}
}
async function atomic(file,data){await writeFile(file+'.tmp',JSON.stringify(data,null,2)+'\n',{mode:0o600});await rename(file+'.tmp',file);}
export async function run({refreshDatabase=true,cache=defaultCache,scratchRoot=directory}={}){
 if(typeof refreshDatabase!=='boolean')throw Error('refreshDatabase must be boolean');
 await mkdir(directory,{recursive:true,mode:0o700});await mkdir(cache,{recursive:true,mode:0o700});
 const started=Date.now(),report={date:new Date().toISOString(),status:'running',scanner:'unverified',images:[],sources:[],limitations:['No exploitation or reachability proof. Findings require review; patched vendored code may need evidence-backed exceptions.','Image scans do not inspect mounted user data or a container writable layer.','Source-lock checks cover the listed code manifests, not every minified browser bundle.','Host Go tools have embedded dependency inventory; unmanaged Node uses vendor release/advisory review, not a complete embedded native-library SBOM.','Grist supplements image scans with a runtime-bound Deno release-source lock and shipped Pyodide wheel metadata. This is not a linked Rust-crate SBOM and does not inventory native Python/WASM components. See deployment/maintenance/sandbox-inventory/README.md.','Separate Caddy/Proxmox hosts are outside this VM scan.']};
 const latest=directory+'/security.json';
 await atomic(directory+'/security-progress.json',report);
 let scratch,stage='disk-preflight';
 try{
  // Remove only the preceding command diagnostic, not historical scan evidence.
  // A preflight failure must not point operators at an unrelated old exception.
  await rm(directory+'/security-last-error.log',{force:true});
  report.preflight=diskPreflight(await statfs(directory));if(!report.preflight.passed)throw Error('Disk floor');
  stage='scanner-identity';
  const version=(await command(binary,['--version'],10000)).match(/^Version: (\d+\.\d+\.\d+)/)?.[1];
  if(!version)throw Error('Unrecognized scanner version');
  report.scanner='Trivy '+version;report.scannerSha256=createHash('sha256').update(await readFile(binary)).digest('hex');
  stage='advisory-database';
  if(refreshDatabase){
   await command(binary,['image','--disable-telemetry','--cache-dir',cache,'--db-repository','ghcr.io/aquasecurity/trivy-db:2','--download-db-only','--no-progress'],300000);
   await command(binary,['image','--disable-telemetry','--cache-dir',cache,'--java-db-repository','ghcr.io/aquasecurity/trivy-java-db:1','--download-java-db-only','--no-progress'],300000);
  }
  const metadata=JSON.parse(await readFile(cache+'/db/metadata.json','utf8'));
  report.database={updatedAt:metadata.UpdatedAt,downloadedAt:metadata.DownloadedAt,refreshRequested:refreshDatabase};
  if(!Number.isFinite(Date.parse(metadata.UpdatedAt))||Date.now()-Date.parse(metadata.UpdatedAt)>48*3600000)throw Error('Vulnerability database is stale');
  stage='runtime-inventory';
  const ids=(await command('docker',['ps','-q','--no-trunc','--filter','name='+productionNamePattern])).trim().split(/\s+/).filter(Boolean);
  if(!ids.length)throw Error('No running production containers');
  const rows=(await command('docker',['inspect','--format',inventoryFormat,...ids])).trim().split('\n').map(line=>JSON.parse(line));
  const inventory=imageInventory(rows);
  report.expectedImages=inventory.length;report.containers=inventory.reduce((n,i)=>n+i.containers.length,0);
  if(report.containers!==ids.length)throw Error('Production container inventory changed during inspection');
  scratch=await mkdtemp(path.join(scratchRoot,'security-scratch-'));
  const flags=['--disable-telemetry','--cache-dir',cache,'--scanners','vuln','--offline-scan','--skip-db-update','--skip-java-db-update','--parallel','1','--timeout','8m','--no-progress','--list-all-pkgs','--format','json'];
  async function scan(kind,target,extra=[]){
   const output=path.join(scratch,'scan.json');
   await command(binary,[kind,...flags,...extra,'--output',output,target],510000);
   return summarize(JSON.parse(await readFile(output,'utf8')));
  }
  stage='runtime-image-scan';
  for(const item of inventory){
   try{const result=await scan('image',item.id,['--image-src','docker']);report.images.push({...item,status:imageScanStatus(result),method:'local-image',...result});}
   catch{
    const fallback=registryFallback(item,refreshDatabase);
    try{
     if(!fallback)throw Error('No reviewed fallback');
     const result=await scan('image',fallback,['--image-src','remote','--sbom-sources','']);
     report.images.push({...item,status:imageScanStatus(result),method:'registry-artifact-exact-digest',note:'Local OCI export is incomplete; scanned the same immutable official registry artifact, not container writable data.',...result});
    }catch{report.images.push({...item,status:'failed',note:'Scanner failed; inspect privately or retry this immutable image. No clean result inferred.'});}
   }
   console.log(`Images ${report.images.length}/${inventory.length}: ${report.images.at(-1).status}`);
   await atomic(directory+'/security-progress.json',report);
  }
  // Minimal dpkg snapshot only: never traverse /home, /opt data or the live rootfs.
  stage='host-package-scan';
  const osRoot=path.join(scratch,'host');
  await mkdir(osRoot+'/etc',{recursive:true});await mkdir(osRoot+'/var/lib/dpkg',{recursive:true});
  await copyFile('/etc/os-release',osRoot+'/etc/os-release');await copyFile('/etc/debian_version',osRoot+'/etc/debian_version');await copyFile('/var/lib/dpkg/status',osRoot+'/var/lib/dpkg/status');
  report.host={status:'checked',...await scan('rootfs',osRoot,['--pkg-types','os'])};
  if(!report.host.packages)throw Error('Host package inventory was empty');
  stage='running-kernel-scan';
  // Keep this evidence after scratch cleanup. Signed Debian kernel packages
  // require Built-Using source attribution, independent of newer headers.
  await mkdir(directory+'/kernel-scans',{recursive:true,mode:0o700});
  const kernelEvidence=await mkdtemp(directory+'/kernel-scans/scan-');
  try{report.sources.push({...await scanRunningKernel({command,binary,cache,directory:kernelEvidence,summarize}),evidenceDirectory:kernelEvidence});}
  catch{report.sources.push({name:'host-running-kernel',scope:'host-running-kernel',status:'failed',evidenceDirectory:kernelEvidence,note:'Running kernel coverage failed; installed headers do not provide security clearance.'});}
  // Only named maintenance executables: never walk live data or secret paths.
  stage='host-tool-scan';
  const hostTools=JSON.parse(await readFile(new URL('./host-tools/runtime-artifacts.json',import.meta.url),'utf8'));
  for(const tool of hostTools){
   try{
    const dest=path.join(scratch,'host-tool-'+tool.name);await mkdir(dest);
    await copyFile(tool.path,path.join(dest,tool.name));
    const sha256=createHash('sha256').update(await readFile(path.join(dest,tool.name))).digest('hex');
    const result=await scan('rootfs',dest,['--pkg-types','library']);
    report.sources.push({name:tool.name,scope:'host-runtime-tool',sha256,...result,status:result.goModules.length&&result.packages>0?'checked':'incomplete'});
   }catch{report.sources.push({name:tool.name,scope:'host-runtime-tool',status:'failed'});}
  }
  // Explicit code-only roots. Extra/missing source manifests are reported, not
  // interpreted as proof of what is bundled in a deployed static application.
  stage='source-inventory';
  const tracked=(await command('git',['ls-files','-z'])).split('\0').filter(trackedBuildInput);
  const sources=[...tracked.filter(p=>p!==denoLockPath).map(p=>({path:path.join(root,p),name:p,scope:'tracked-build-input'})),{path:'/opt/utilibre/src/cryptpad/package-lock.json',name:'cryptpad/package-lock.json',scope:'mounted-runtime-code'},...await collectDeployedSandboxSources(inventory,command)];
  for(const source of sources){
   if(source.status==='failed'){report.sources.push(source);continue;}
   try{
    const bytes=source.bytes||await readFile(source.path);if(bytes.length>10*1024**2)throw Error('Oversized manifest');
    const dest=path.join(scratch,'manifest-'+report.sources.length);await mkdir(dest);
    await writeFile(path.join(dest,source.filename||scannerManifestName(source.path)),bytes);
    const evidence=Object.fromEntries(['provenance','binding','payloads','note'].filter(k=>source[k]).map(k=>[k,source[k]]));
    const result=await scan('fs',dest,['--pkg-types','library']);
    report.sources.push({name:source.name,scope:source.scope,...evidence,sha256:createHash('sha256').update(bytes).digest('hex'),...result,status:sourceScanStatus(source,result)});
   }catch{report.sources.push({name:source.name,scope:source.scope,status:'failed'});}
  }
  report.status=report.images.some(x=>x.status!=='checked')||report.sources.some(x=>x.status!=='checked')?'incomplete':'checked';
 }catch{report.status='failed';report.failureStage=stage;report.error=failureSummary(stage,report.preflight);}
 finally{
  if(scratch)await rm(scratch,{recursive:true,force:true});
  report.completedAt=new Date().toISOString();report.elapsedSeconds=Math.round((Date.now()-started)/1000);
  await atomic(latest,report);await atomic(directory+'/security-progress.json',report);
  console.log(JSON.stringify({status:report.status,images:report.images.length,report:latest,elapsedSeconds:report.elapsedSeconds}));
 }
 if(report.status!=='checked')process.exitCode=1;
 return report;
}
export function scanOptions(args,environment=process.env){
 if(!args.length)return {};
 if(args.length!==1||args[0]!=='--offline')throw Error('Usage: security-review.mjs [--offline]');
 return {refreshDatabase:false,cache:environment.TRIVY_CACHE_DIR||defaultCache,scratchRoot:environment.TMPDIR||directory};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run(scanOptions(process.argv.slice(2)));
