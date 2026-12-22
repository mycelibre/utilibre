// Source-package advisories can be assigned to unrelated binary subpackages.
// Review only named component-specific CVEs, with the real dpkg file inventory.
// Do not mark the affected sibling package, complete image or host as repaired.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {validateDecision} from './triage.mjs';

const mountIds=new Set(['CVE-2026-76642','CVE-2026-78409','CVE-2026-78410','CVE-2026-53613']);
const mountSiblings=new Set(['bsdutils','bsdextrautils','libblkid1','liblastlog2-2','libsmartcols1','libuuid1','login','util-linux','util-linux-extra','libfdisk1','eject','fdisk','uuid-runtime']);
const nsenterSiblings=new Set([...mountSiblings,'libmount1','mount']);
nsenterSiblings.delete('util-linux');
const ncursesSiblings=new Set(['libncursesw6','libncurses6','libncurses-dev','libtinfo6','ncurses-base']);
// Both fixes change src/home/homed-home.c. The v252/v257 src/home/meson.build
// compiles it into systemd-homed, not libshared or the system manager. Debian
// splits homed into its own package. Still check each installed file inventory;
// never waive systemd-homed or a package actually containing that component.
const homedSiblings=new Set(['libsystemd0','libudev1','udev','systemd-timesyncd','systemd-resolved','libnss-myhostname','libnss-resolve','libpam-systemd','systemd-sysv','systemd','libsystemd-shared','systemd-cryptsetup','libnss-systemd']);
// The first two fixes change the KDC executable. The last two change
// libkrb5 itself, even though a KDC is involved in the advisory description.
const kerberosComponents = new Map([
 ['CVE-2026-137717', ['cfe13f2', 'src/kdc/kdc_preauth.c']],
 ['CVE-2026-131918', ['3b1a94f', 'src/kdc/kdc_util.c']],
 ['CVE-2026-144714', ['eddd55a', 'src/lib/krb5/krb/walk_rtree.c']],
 ['CVE-2026-144713', ['944dcae', 'src/lib/krb5/os/localauth.c and localauth_rule.c']],
]);
const kerberosLibraries = new Map([
 ['libgssapi-krb5-2', 'libgssapi_krb5.so.2.2'], ['libgssrpc4t64', 'libgssrpc.so.4.2'],
 ['libk5crypto3', 'libk5crypto.so.3.1'], ['libkadm5clnt-mit12', 'libkadm5clnt_mit.so.12.0'],
 ['libkrb5-3', 'libkrb5.so.3.3'], ['libkrb5support0', 'libkrb5support.so.0.1'],
]);

function kerberosEvidence(item, files) {
 const [commit, component] = kerberosComponents.get(item.id);
 const kdc = component.startsWith('src/kdc/');
 if (item.type === 'alpine' && item.package === 'krb5-libs') {
  if (!kdc || !files.includes('/usr/lib/libkrb5.so.3') || !files.includes('/usr/lib/libkrb5.so.3.3') ||
      !files.every(p => /^\/usr\/lib\/(?:lib(?:gssapi_krb5|gssrpc|k5crypto|kadm5(?:clnt|srv)_mit|kdb5|krad|krb5|krb5support)\.so\.\d+(?:\.\d+)?|krb5\/plugins\/(?:kdb\/db2|preauth\/(?:otp|spake|test)|tls\/k5tls)\.so)$/.test(p))) return null;
 } else {
  const lib = kerberosLibraries.get(item.package);
  if (!['debian', 'ubuntu'].includes(item.type) || !lib || (!kdc && item.package === 'libkrb5-3')) return null;
  const base = '/usr/lib/x86_64-linux-gnu/';
  const doc = '/usr/share/doc/' + item.package;
  const allowed = new Set(['/.', '/usr', '/usr/lib', base.slice(0,-1), base + lib,
   base + lib.slice(0,lib.lastIndexOf('.')), '/usr/share', '/usr/share/doc', doc,
   ...['README.Debian','README.gz','changelog.Debian.gz','copyright'].map(name => doc + '/' + name),
   '/usr/share/lintian', '/usr/share/lintian/overrides', '/usr/share/lintian/overrides/' + item.package]);
  if (item.package === 'libgssapi-krb5-2') {
   for (const p of ['/etc','/etc/gss','/etc/gss/mech.d']) allowed.add(p);
  }
  if (item.package === 'libkrb5-3') {
   for (const p of ['','/plugins','/plugins/libkrb5','/plugins/preauth','/plugins/preauth/spake.so']) {
    allowed.add(base + 'krb5' + p);
   }
  }
  if (!files.includes(base + lib) || !files.includes(base + lib.slice(0,lib.lastIndexOf('.'))) ||
      !files.every(p => allowed.has(p))) return null;
 }
 return {component, source:'https://github.com/krb5/krb5/commit/' + commit,
  checkSeparately:kdc ? 'krb5kdc' : 'libkrb5.so.3'};
}

// Checked against the GCC 14.2.0-19 Debian amd64 package split. A template
// instantiation can live in a caller even when the shared library is clean.
const cxxSources = new Map([
 ['CVE-2026-102010', 'include/ext/pb_ds/detail/binary_heap_/erase_fn_imps.hpp'],
 ['CVE-2026-114690', 'include/parallel/search.h'],
 ['CVE-2026-114691', 'include/bits/stl_bvector.h'],
 ['CVE-2026-115455', 'include/std/bitset'],
 ['CVE-2026-115456', 'src/c++17/floating_from_chars.cc'],
 ['CVE-2026-125709', 'include/bits/fstream.tcc'],
 ['CVE-2026-95619', 'libsupc++/new_opa.cc'],
]);

function gccEvidence(item, files) {
 if (item.type !== 'debian' || item.installed !== '14.2.0-19' || item.scope !== 'runtime-image') return null;
 const allowed = new Set(['/.', '/usr', '/usr/share', '/usr/share/doc']);
 const base = '/usr/share/doc/gcc-14-base';
 const runtime = '/usr/lib/x86_64-linux-gnu/libgcc_s.so.1';
 if (item.package === 'gcc-14-base') {
  allowed.add(base);
  for (const name of ['README.Debian.amd64.gz', 'TODO.Debian', 'changelog.Debian.gz', 'copyright']) {
   allowed.add(base + '/' + name);
  }
  if (!files.includes(base + '/copyright')) return null;
 } else if (item.package === 'libgcc-s1') {
  for (const file of ['/usr/lib', '/usr/lib/x86_64-linux-gnu', runtime, '/usr/share/doc/libgcc-s1',
   '/usr/share/lintian', '/usr/share/lintian/overrides', '/usr/share/lintian/overrides/libgcc-s1']) allowed.add(file);
  if (!files.includes(runtime)) return null;
 } else return null;
 if (!files.every(path => allowed.has(path))) return null;
 return {component:'libstdc++-v3/' + cxxSources.get(item.id),
  packagePayload:item.package === 'gcc-14-base' ? 'documentation' : 'GCC C runtime',
  checkSeparately:'libstdc++6, C++ headers and compiled consumers'};
}

// Evidence for an operator only. Keep this out of absentComponent() and the
// decision writer. A sibling package (notably sqlite3 in Kuma) may need repair.
export function binaryScopeEvidence(item, files) {
 if (!item || !Array.isArray(files) || new Set(files).size !== files.length ||
     files.some(path => typeof path !== 'string')) return null;
 if (kerberosComponents.has(item.id)) return kerberosEvidence(item, files);
 if (cxxSources.has(item.id)) return gccEvidence(item, files);
 if (item.type === 'alpine' && item.id === 'CVE-2026-119586' && item.package === 'sqlite-libs' &&
     files.length === 2 && files.includes('/usr/lib/libsqlite3.so.0') &&
     files.some(p => /^\/usr\/lib\/libsqlite3\.so\.3\.(?:53\.4|54\.1)$/.test(p))) {
  return {component:'SQLite .recover shell', packagePayload:'shared library',
   checkSeparately:'/usr/bin/sqlite3'};
 }
 if (item.type !== 'debian') return null;
 if (item.id === 'CVE-2026-119586' && item.package === 'libsqlite3-0') {
  const lib = '/usr/lib/x86_64-linux-gnu/libsqlite3.so.';
  const allowed = new Set(['/.','/usr','/usr/lib','/usr/lib/x86_64-linux-gnu','/usr/share',
   '/usr/share/doc','/usr/share/doc/libsqlite3-0',lib+'0',lib+'3.54.1']);
  if (files.includes(lib+'0') && files.includes(lib+'3.54.1') &&
      files.every(path => allowed.has(path) ||
       /^\/usr\/share\/doc\/libsqlite3-0\/(?:copyright|README\.Debian|changelog(?:\.Debian|\.html)?\.gz)$/.test(path))) {
   return {component:'SQLite .recover shell', packagePayload:'shared library and documentation',
    checkSeparately:'/usr/bin/sqlite3'};
  }
 }
 if (item.id === 'CVE-2026-150246' && item.package === 'login.defs' && files.length === 2 &&
     files.includes('/etc/login.defs') && files.includes('/usr/share/doc/login.defs/copyright')) {
  return {component:'shadow account tools', packagePayload:'configuration and copyright',
   checkSeparately:'/usr/sbin/usermod'};
 }
 return null;
}

export function absentComponent(item,files){
 if(!Array.isArray(files)||files.length<2||files.some(p=>!p.startsWith('/')))return null;
 // October MariaDB advisories concern SQL execution/serialization in the
 // server and (86047 only) mariadb-dump, not Connector/C or common config.
 // Keep the affected server/client-executable packages outside this rule.
 if(['CVE-2026-85746','CVE-2026-92262','CVE-2026-86047','CVE-2026-97380'].includes(item.id)&&['libmariadb3','mariadb-common'].includes(item.package)&&!files.some(p=>/\/(?:mariadbd|mysqld|mariadb-dump|mysqldump)(?:\.|$)|\/sql\//.test(p)))
  return 'MariaDB server ST_AsText / table-name encoding / GRANT PROXY / SHOW CREATE, and mariadb-dump SQL serialization; not Connector/C or the common configuration subpackage';
 if(item.id==='CVE-2026-102523'&&['libmariadb3','mariadb-common'].includes(item.package)&&!files.some(p=>/\/(?:mariadbd|mysqld|ha_partition)(?:\.|$)|\/sql\//.test(p)))
  return 'MariaDB server ALTER TABLE CONVERT PARTITION filename encoding; not Connector/C or common configuration. Upstream scope: https://github.com/MariaDB/server/security/advisories/GHSA-h4vr-wpff-jfx4';
 if(item.id==='CVE-2026-12064'&&/^libcurl(?:3|4)(?:t64)?(?:-gnutls|-openssl-dev|-gnutls-dev)?$/.test(item.package)&&!files.some(p=>/\/(?:s?bin)\/curl$/.test(p)))
  return 'curl CLI --proto-default SSH option initialization; upstream explicitly excludes libcurl (https://curl.se/docs/CVE-2026-12064.html)';
 if(item.id==='CVE-2026-6276'&&item.package==='curl'&&!files.some(p=>/\/libcurl[^/]*\.(?:so|a)/.test(p)))
  return 'libcurl easy-handle custom-Host cookie reuse; upstream explicitly excludes the curl CLI (https://curl.se/docs/CVE-2026-6276.html)';
 if(item.id==='CVE-2026-8927'&&item.package==='curl'&&!files.some(p=>/\/libcurl[^/]*\.(?:so|a)/.test(p)))
  return 'libcurl reused-handle environment-proxy Digest authentication; upstream explicitly excludes the curl CLI (https://curl.se/docs/CVE-2026-8927.html)';
 if(mountIds.has(item.id)&&mountSiblings.has(item.package)&&!files.some(p=>/\/(?:mount|umount)$|\/libmount\.(?:so|a)/.test(p)))
  return 'mount(8) and libmount privileged mount-hook/path handling';
 if(item.id==='CVE-2026-78408'&&nsenterSiblings.has(item.package)&&!files.some(p=>/\/nsenter$/.test(p)))
  return 'the nsenter --join-cgroup executable implementation';
 if(item.id==='CVE-2025-69720'&&ncursesSiblings.has(item.package)&&!files.some(p=>/\/infocmp$/.test(p)))
  return 'infocmp progs/infocmp.c analyze_string';
 if(item.id==='CVE-2026-60002'&&['openssh-server','openssh-sftp-server'].includes(item.package)&&!files.some(p=>/\/(?:s?bin|libexec)\/ssh$/.test(p)))
  return 'the ssh client host-key re-exchange code (upstream says client-only)';
 if(item.id==='CVE-2026-106583'&&['openssh-server','openssh-sftp-server'].includes(item.package)&&!files.some(p=>/\/(?:s?bin|libexec)\/ssh$/.test(p)))
  return 'the ssh client command-line username validation in readconf.c, upstream 0c4c9a7b320bd7ff61c4a2dc345cb2e27e9663b2; not sshd or sftp-server';
 if(['CVE-2026-106553','CVE-2026-106555'].includes(item.id)&&['openssh-client','openssh-sftp-server'].includes(item.package)&&!files.some(p=>/\/(?:sshd|sshd-auth|sshd-session)$/.test(p)))
  return 'the sshd server GSSAPI authentication/credential state in auth2.c, monitor.c and gss-serv.c; upstream 670510d1e190b0f4e47066f24498c04ada1da0f0 and 6f9cd19af05aa828d7778cfb047faaed1679e8b7; not client-side GSSAPI or the SFTP subsystem';
 if(item.id==='CVE-2026-16742'&&homedSiblings.has(item.package)&&!files.some(p=>/\/(?:systemd-homed|systemd-homework|homectl)(?:\.|$)/.test(p)))
  return 'systemd-homed src/home/homed-home.c identity verification';
 if(item.id==='CVE-2026-9538'&&['perl-base','libperl5.36','libperl5.40'].includes(item.package)&&!files.some(p=>/\/Archive\/Tar(?:\.pm|\/)/.test(p)))
  return 'the separate Perl Archive::Tar module _read_tar function';
 if(item.id==='CVE-2026-34980'&&['libcups2','libcups2t64'].includes(item.package)&&!files.some(p=>/\/(?:cupsd|cups-exec)(?:\.|$)|\/scheduler\//.test(p)))
  return 'the cupsd scheduler job option/PPD control parsing, not the CUPS client library; upstream repair 8d0f51cac24cb5bf949c5b6a221e51a150d982e3 changes scheduler/job.c only';
 if(item.id==='CVE-2026-55453'&&['libcups2','libcups2t64'].includes(item.package)&&!files.some(p=>/\/(?:cupsd|cups-exec|foomatic-rip)(?:\.|$)|\/(?:backend|scheduler)\//.test(p)))
  return 'the CUPS ipp backend status-line/PPD injection, not libcups IPP parsing. Upstream GHSA-7hqf-mfhx-7r3v and d41cf0616688721e9d435d54118c4c8a36ed596a change backend/ipp.c quote_string only; no client-library source is changed';
 if(item.id==='CVE-2026-74860'&&['libxml2','libxml2-dev','libxml2-utils'].includes(item.package)&&!files.some(p=>/python|libxml2mod|libxml2\.py/i.test(p)))
  return 'the separate libxml2 Python SAX binding libxml_xmlSAXAttributeDecl (not the C library or lxml); upstream fix f41e1865781f74d1cadfe2fbdfeefed946026f12 changes python/libxml.c';
 return null;
}

export function run(){
 process.umask(0o077);
 const base='/var/lib/utilibre-maintenance/',queue=JSON.parse(fs.readFileSync(base+'security-queue.json')),scan=JSON.parse(fs.readFileSync(base+'security.json'));
 assert.equal(scan.status,'checked');assert.equal(queue.status,'current');assert.equal(queue.scanDate,scan.completedAt);
 assert(Date.now()-Date.parse(scan.completedAt)<86400000,'Fresh scanner evidence required');
 const cache=new Map,rows=[],skipped=[];
 const exec=(name,args)=>execFileSync(name,args,{encoding:'utf8',timeout:10000,maxBuffer:4*1024**2,stdio:['ignore','pipe','pipe']}).trim();
 for(const item of queue.items){
  if(item.status!=='needs-review'||!['runtime-image','host-os'].includes(item.scope)||!['debian','ubuntu'].includes(item.type))continue;
  if(!absentComponent(item,['/.','/usr']))continue;
  const key=[item.artifact,item.package,item.installed].join('|');
  if(!cache.has(key)){
   try{
    let cmd='dpkg-query',prefix=[];
    if(item.scope==='runtime-image'){
     const im=scan.images.find(x=>x.id===item.artifact);assert.equal(im?.status,'checked');
     const name=item.containers[0];assert.equal(exec('docker',['inspect','--format','{{.Image}}',name]),item.artifact);
     cmd='docker';prefix=['exec',name,'dpkg-query'];
    }else assert.equal(scan.host.status,'checked');
    assert.equal(exec(cmd,[...prefix,'-W','-f=${Version}',item.package]),item.installed);
    cache.set(key,exec(cmd,[...prefix,'-L',item.package]).split('\n'));
   }catch{cache.set(key,null);skipped.push({package:item.package,artifact:item.artifact});}
  }
  const files=cache.get(key),component=absentComponent(item,files);if(!component)continue;
  const reason=`Component-specific advisory: ${component}. This exact installed ${item.package} ${item.installed} dpkg file inventory contains none of that component. Binary subpackage attribution only: the affected sibling package and any same-image findings remain open. https://security-tracker.debian.org/tracker/${item.id} . No claim that the entire source package, service or host is safe.`;
  rows.push(validateDecision({key:item.key,status:'not-affected',reason,expiresAt:new Date(Date.now()+7*86400000).toISOString()}));
 }
 const report=JSON.stringify({date:new Date().toISOString(),scanDate:scan.completedAt,applied:false,decisions:rows,inventories:[...cache],skipped},null,2)+'\n';
 fs.writeFileSync(base+'binary-scope-review-'+Date.now()+'.json',report,{mode:0o600,flag:'wx'});
 fs.writeFileSync(base+'binary-scope-review.json',report,{mode:0o600});
 console.log(JSON.stringify({exactBinaryFindingsReviewed:rows.length,inventoryGroups:cache.size,unverifiedGroups:skipped.length,applied:false}));
 return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run();
