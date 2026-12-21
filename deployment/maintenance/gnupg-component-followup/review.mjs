import fs from 'node:fs';
import cp from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {eligible,prove,exporter5,expectedPin,expectedVersion,sha} from './policy.mjs';
import {inventory,command} from '../component-followup/inventory.mjs';
import {payloadManifest} from '../vendor-leaves-final/dhi-proof.mjs';
import {freshScan} from '../review-native-backports.mjs';
import {validateDecision} from '../triage.mjs';
process.umask(0o077);
const root='/var/lib/utilibre-maintenance',dir=root+'/gnupg-component-followup-20261012';
const scratch=fs.realpathSync(process.env.TMPDIR || '/var/tmp/codex');
assert(scratch==='/var/tmp/codex'||scratch.startsWith('/var/tmp/codex/'),'Use disk scratch under /var/tmp/codex');
const read=p=>JSON.parse(fs.readFileSync(p));
const scan=read(root+'/security.json'),queue=read(root+'/security-queue.json');freshScan(queue,scan);assert.equal(scan.status,'checked');
function readIndex(folder,successor){
 if(!successor)return fs.readFileSync(folder+'/package-index.txt','utf8');
 const bytes=fs.readFileSync(folder+'/Packages.gz');
 assert.equal(sha(bytes),'97f445fa934d16cd470147a485b1d154f9dcf6ff5d9e4f13d75b68122383b14b','Index differs from signed DHI release');
 return gunzipSync(bytes,{maxOutputLength:64*1024**2}).toString('utf8');
}
const indexes=new Map();
const parseIndex=text=>text.split(/\n\s*\n/).map(t=>Object.fromEntries(t.split('\n').filter(l=>/^[\w-]+: /.test(l)).map(l=>[l.slice(0,l.indexOf(':')),l.slice(l.indexOf(':')+2)])));
const archives=new Map(),cache=new Map(),evidence=[],decisions=[],skipped=[];
function archive(item){
 const p=item.package,key=expectedPin(item),version=expectedVersion(item);
 if(archives.has(key))return archives.get(key);
 const successor=item.artifact===exporter5;
 const folder=successor?process.env.UTILIBRE_DHI5_ARCHIVES:dir+'/packages';
 assert(folder && path.isAbsolute(folder),'Missing DHI archive directory');
 if(!indexes.has(folder))indexes.set(folder,parseIndex(readIndex(folder,successor)));
 const index=indexes.get(folder);
 const filename=fs.readdirSync(folder).find(f=>f.startsWith(p+'_'+version+'_')&&f.endsWith('.deb'));assert(filename);
 const file=path.join(folder,filename),hash=sha(fs.readFileSync(file));assert.equal(hash,key);
 assert(index.some(s=>s.Package===p&&s.Version===version&&s.SHA256===hash));
 assert.equal(command('dpkg-deb',['-f',file,'Package']),p);assert.equal(command('dpkg-deb',['-f',file,'Version']),version);
 const tmp=fs.mkdtempSync(path.join(scratch,'gnupg-payload-'+new Date().toISOString().slice(0,10)+'-'));
 try{command('dpkg-deb',['-x',file,tmp]);const manifest=payloadManifest(tmp);assert(!manifest.some(f=>/tpm2daemon|tpm2d/i.test(f.path)));archives.set(key,{hash,manifest});return archives.get(key);}
 finally{assert(path.dirname(tmp)===scratch&&path.basename(tmp).startsWith('gnupg-payload-'));fs.rmSync(tmp,{recursive:true});}
}
function absence(name,image){
 const packages=command('docker',['exec',name,'dpkg-query','-W','-f=${binary:Package}|${db:Status-Status}\n']);
 const tpmInstalled=packages.split('\n').some(l=>/^tpm2daemon(?::[^|]+)?\|installed$/.test(l));
 // Only executable/library installation trees: never read user documents or
 // enumerate user-account data. No links followed, no ignored find errors.
 const dirs=['/usr','/opt','/bin','/sbin','/lib'];
 const match=['-iname','*tpm2daemon*','-o','-iname','*tpm2d*'];
 let found;
 if(image===exporter5){
  // The unprivileged exporter cannot enumerate one dependency directory.
  // Inspect names from the host, without granting privileges inside the app.
  const identity=()=>{
   const state=command('docker',['inspect','--format','{{.Id}} {{.Image}} {{.State.Running}} {{.State.Pid}} {{len .Mounts}}',name]);
   const [id,runningImage,running,pid,mounts]=state.split(' ');
   assert.match(id,/^[a-f0-9]{64}$/);assert.equal(runningImage,exporter5);
   assert.equal(running,'true');assert.match(pid,/^[1-9][0-9]*$/);assert.equal(mounts,'0');
   return {id,pid};
  };
  const start=identity();
  found=command('find',['-P',...dirs.map(d=>'/proc/'+start.pid+'/root'+d),...match]);
  assert.deepEqual(identity(),start,'Exporter changed during inventory');
 }else found=command('docker',['exec',name,'find',...dirs,...match]);
 return {tpmInstalled,tpmPaths:found?found.split('\n'):[],tpmSearchComplete:true};
}
for(const item of queue.items.filter(eligible)){
 const key=item.artifact+'|'+item.package;
 try{
  const name=item.containers[0];
  assert.equal(scan.images.find(i=>i.id===item.artifact)?.status,'checked');
  assert.equal(command('docker',['inspect','--format','{{.Image}}',name]),item.artifact);
  assert.equal(command('docker',['inspect','--format','{{.State.Running}}',name]),'true');
  if(!cache.has(key)){
   const signed=archive(item),inv=inventory(item.package,name);assert.equal(inv.installed,expectedVersion(item));
   const actual=inv.records.filter(r=>r.type!=='directory').map(r=>r.type==='regular'?{path:r.path,type:'file',sha256:r.sha256}:r.type==='symlink'?{path:r.path,type:'symlink',target:r.target}:r).sort((a,b)=>a.path.localeCompare(b.path));
   assert.deepEqual(actual,signed.manifest,'Live package payload differs from authenticated archive (including missing docs)');
   const proof={image:item.artifact,container:name,package:item.package,actualVersion:inv.installed,archiveSha256:signed.hash,authenticatedIndex:true,payloadExact:true,fileCount:actual.length,inventorySha256:sha(JSON.stringify(inv.records)),...absence(name,item.artifact),records:inv.records};
   if(item.package==='gpgv'&&item.artifact!==exporter5){
    const bytes=cp.execFileSync('docker',['exec',name,'cat','/var/lib/dpkg/status.d/gpgv'],{timeout:10000,maxBuffer:16384});
    const status=bytes.toString();assert.match(status,/^Package: gpgv$/m);assert.match(status,/^Source: gnupg2$/m);
    proof.residual={path:'/var/lib/dpkg/status.d/gpgv',version:status.match(/^Version: (.+)$/m)?.[1],sha256:sha(bytes)};
   }
   cache.set(key,proof);evidence.push(proof);
  }
  const p=cache.get(key);prove(item,p);
  assert.equal(command('docker',['inspect','--format','{{.Image}}',name]),item.artifact,'Deployment changed during inventory');
  const stale=item.installed===p.actualVersion?'':' Scanner '+item.installed+' is the verified residual status.d/gpgv fragment; actual payload is '+p.actualVersion+'.';
  decisions.push(validateDecision({key:item.key,status:'not-affected',expiresAt:new Date(Date.now()+7*86400000).toISOString(),reason:`CVE-2026-24882 affects PKDECRYPT in the separate tpm2daemon executable, not these GnuPG sibling programs/data. Actual ${item.package} ${p.actualVersion} fully matches authenticated Debian/DHI archive SHA256 ${p.archiveSha256}, including every regular file and symlink. tpm2daemon is not installed and a successful search of executable/library installation trees found no daemon. Exact current image ${p.image}; inventory SHA256 ${p.inventorySha256}.${stale} https://security-tracker.debian.org/tracker/CVE-2026-24882 ; https://github.com/gpg/gnupg/blob/gnupg-2.4.7/tpm2d/Makefile.am . Evidence: gnupg-component-followup-20261012/evidence.json. No binary was repaired or removed; raw findings retained. This does not cover another GnuPG CVE, an installed daemon, other versions or an unverified image.`}));
 }catch(e){skipped.push({key:item.key,container:item.containers[0],package:item.package,version:item.installed,error:String(e.message).slice(0,240)});}
}
assert.equal(read(root+'/security.json').completedAt,scan.completedAt,'Concurrent scan invalidates review');
for(const p of evidence)assert.equal(command('docker',['inspect','--format','{{.Image}}',p.container]),p.image,'Concurrent deployment invalidates review');
const date=new Date().toISOString();fs.writeFileSync(dir+'/evidence.json',JSON.stringify({date,scanDate:scan.completedAt,evidence},null,2)+'\n');
fs.writeFileSync(dir+'/review.json',JSON.stringify({date,scanDate:scan.completedAt,applied:false,decisions,skipped,evidenceSha256:sha(fs.readFileSync(dir+'/evidence.json'))},null,2)+'\n');
console.log(JSON.stringify({prepared:decisions.length,inventoryGroups:evidence.length,skipped,applied:false}));
