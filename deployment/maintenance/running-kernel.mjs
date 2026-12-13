// Inventory the booted Debian kernel independently of installed headers and
// newer, inactive images. Signed packages name the signing source in Source;
// Built-Using identifies the actual Linux implementation we must assess.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function kernelInventory(status,{release,version,bootId,osRelease,configSha256,imageSha256}){
 assert.match(release,/^[a-zA-Z0-9.+_-]{1,120}$/);
 assert.match(bootId,/^[a-f0-9-]{36}$/);
 assert.match(osRelease,/^ID=debian$/m);
 const distro=osRelease.match(/^VERSION_ID="?([0-9]+(?:\.[0-9]+)?)"?$/m)?.[1];
 assert(distro,'Missing Debian release identity');
 const name='linux-image-'+release;
 const records=status.trim().split(/\n\s*\n/).map(block=>{
  const fields={};let last;
  for(const line of block.split('\n')){
   if(/^[ \t]/.test(line)){if(last)fields[last]+=' '+line.trim();continue;}
   const m=line.match(/^([A-Za-z0-9-]+): (.*)$/);if(!m)continue;
   assert(!Object.hasOwn(fields,m[1]),'Duplicate dpkg field');last=m[1];fields[last]=m[2];
  }
  return fields;
 });
 const matches=records.filter(x=>x.Package===name&&x.Status==='install ok installed');
 assert.equal(matches.length,1,'Booted kernel package must be installed and unambiguous');
 const pkg=matches[0];assert.equal(pkg.Architecture,'amd64');
 assert.match(pkg.Version,/^[0-9][0-9A-Za-z.+:~_-]+$/);
 let sourceVersion;
 if(/^linux-signed-amd64 \([^()]+\)$/.test(pkg.Source||'')){
  const built=(pkg['Built-Using']||'').split(',').map(s=>s.trim()).filter(s=>/^linux \(= /.test(s));
  assert.equal(built.length,1,'Signed kernel needs exact Linux Built-Using');
  sourceVersion=built[0].match(/^linux \(= ([0-9][0-9A-Za-z.+:~_-]+)\)$/)?.[1];
 }else{
  const source=(pkg.Source||'').match(/^linux(?: \(([^()]+)\))?$/);
  assert(source,'Unsupported kernel source package');sourceVersion=source[1]||pkg.Version;
 }
 assert(sourceVersion,'Unrecognized Linux source version');
 assert.equal(version.match(/(?:^| )Debian ([^ ]+) /)?.[1],sourceVersion,'Running build differs from installed package metadata');
 for(const value of [configSha256,imageSha256])assert.match(value,/^[a-f0-9]{64}$/);
 const binding={release,version,bootId,package:name,installed:pkg.Version,architecture:pkg.Architecture,
  signingSource:pkg.Source,sourceName:'linux',sourceVersion,builtUsing:pkg['Built-Using']||null,
  packageRecordSha256:sha(JSON.stringify(pkg)),configSha256,imageSha256,distro};
 const purl=`pkg:deb/debian/${encodeURIComponent(name)}@${encodeURIComponent(pkg.Version)}?arch=amd64&distro=debian-${distro}`;
 const sbom={bomFormat:'CycloneDX',specVersion:'1.5',version:1,
  metadata:{component:{type:'application',name:'booted-debian-kernel',version:release,'bom-ref':'kernel-inventory'}},
  components:[{type:'operating-system',name:'debian',version:distro,'bom-ref':'debian'},
   {type:'library',name,version:pkg.Version,'bom-ref':purl,purl,properties:[
    {name:'aquasecurity:trivy:SrcName',value:'linux'},
    {name:'aquasecurity:trivy:SrcVersion',value:sourceVersion}]}],
  dependencies:[{ref:'kernel-inventory',dependsOn:['debian']},{ref:'debian',dependsOn:[purl]},{ref:purl,dependsOn:[]}]};
 return {binding,sbom,sha256:sha(JSON.stringify(binding))};
}
export async function collectRunningKernel(){
 const release=os.release();assert.equal(os.arch(),'x64','Unsupported running architecture');
 return kernelInventory(await readFile('/var/lib/dpkg/status','utf8'),{
  release,version:os.version(),bootId:(await readFile('/proc/sys/kernel/random/boot_id','utf8')).trim(),
  osRelease:await readFile('/etc/os-release','utf8'),
  configSha256:sha(await readFile('/boot/config-'+release)),imageSha256:sha(await readFile('/boot/vmlinuz-'+release))});
}
export async function scanRunningKernel({command,binary,cache,directory,summarize}){
 const inventory=await collectRunningKernel();
 const input=directory+'/running-kernel.cdx.json',output=directory+'/running-kernel.raw.json';
 await writeFile(input,JSON.stringify(inventory.sbom,null,2)+'\n',{mode:0o600});
 await command(binary,['sbom','--disable-telemetry','--cache-dir',cache,'--scanners','vuln',
  '--offline-scan','--skip-db-update','--skip-java-db-update','--timeout','4m',
  '--no-progress','--list-all-pkgs','--format','json','--pkg-types','os','--output',output,input],300000);
 const raw=JSON.parse(await readFile(output,'utf8'));
 const packages=(raw.Results||[]).flatMap(r=>r.Packages||[]);
 assert.equal(packages.length,1,'Running-kernel SBOM must scan exactly one package');
 const pkg=packages[0],b=inventory.binding;
 assert.equal(pkg.Name,b.package);assert.equal(pkg.Version,b.installed);
 assert.equal(pkg.SrcName,'linux');
 assert.equal([pkg.SrcVersion,pkg.SrcRelease].filter(Boolean).join('-'),b.sourceVersion);
 const result=summarize(raw);assert.equal(result.os.inventory,'present');
 const after=await collectRunningKernel();assert.equal(after.sha256,inventory.sha256,'Kernel identity changed during scan');
 return {name:'host-running-kernel',scope:'host-running-kernel',status:'checked',sha256:inventory.sha256,
  binding:b,...result,scannedAt:new Date().toISOString(),
  sbomSha256:sha(await readFile(input)),rawSha256:sha(await readFile(output)),
  note:'Booted kernel source mapped from Debian package Built-Using and checked against uname build. Installed headers and inactive kernels do not establish runtime coverage. Raw output retained; no package metadata changed.'};
}
