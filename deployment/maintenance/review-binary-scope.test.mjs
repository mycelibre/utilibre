import assert from 'node:assert/strict';
import test from 'node:test';
import {absentComponent,binaryScopeEvidence} from './review-binary-scope.mjs';

test('CUPS scheduler attribution never exempts the server or an included scheduler',()=>{
 const item={id:'CVE-2026-34980',package:'libcups2t64'};
 assert(absentComponent(item,['/.','/usr/lib/x86_64-linux-gnu/libcups.so.2']));
 assert.equal(absentComponent({...item,package:'cups-daemon'},['/.','/usr/sbin/cupsd']),null);
 assert.equal(absentComponent(item,['/.','/usr/sbin/cupsd']),null);
 assert.equal(absentComponent({...item,id:'CVE-2026-99999'},['/.','/usr/lib/libcups.so.2']),null);
});
const files=['/.','/usr/lib/libuuid.so.1'];
test('MariaDB partition finding remains open for server or partition implementation',()=>{
 for(const packageName of ['libmariadb3','mariadb-common']){
  const item={id:'CVE-2026-102523',package:packageName};
  assert.match(absentComponent(item,['/.','/usr/lib/libmariadb.so.3']),/server ALTER TABLE/);
  for(const path of ['/usr/sbin/mariadbd','/usr/sbin/mysqld','/usr/lib/mysql/plugin/ha_partition.so','/src/sql/sql_partition.cc'])assert.equal(absentComponent(item,[...files,path]),null);
 }
 for(const packageName of ['mariadb-server','mariadb-server-core','mariadb-plugin-partition'])assert.equal(absentComponent({id:'CVE-2026-102523',package:packageName},files),null);
 assert.equal(absentComponent({id:'CVE-2026-44172',package:'libmariadb3'},files),null);
});
test('IPP backend injection is not blanket CUPS client clearance',()=>{
 const item={id:'CVE-2026-55453',package:'libcups2t64'};
 assert.match(absentComponent(item,['/.','/usr/lib/libcups.so.2']),/backend status-line/);
 for(const pkg of ['cups','cups-daemon','cups-core-drivers'])assert.equal(absentComponent({...item,package:pkg},files),null);
 for(const p of ['/usr/lib/cups/backend/ipp','/opt/backend/ipp.c','/usr/sbin/cupsd','/usr/lib/cups/cups-exec','/usr/lib/cups/filter/foomatic-rip'])assert.equal(absentComponent(item,[...files,p]),null);
 assert.equal(absentComponent({...item,id:'CVE-2026-55480'},files),null,'Other client-library advisories remain open');
});
test('MariaDB SQL-server and dump advisories do not exempt executable packages',()=>{
 for(const id of ['CVE-2026-85746','CVE-2026-92262','CVE-2026-86047','CVE-2026-97380']){
  for(const packageName of ['libmariadb3','mariadb-common']){
   const item={id,package:packageName};assert.match(absentComponent(item,['/.','/usr/lib/libmariadb.so.3']),/MariaDB server/);
   for(const binary of ['mariadbd','mysqld','mariadb-dump','mysqldump'])assert.equal(absentComponent(item,['/.','/usr/bin/'+binary]),null);
  }
  for(const packageName of ['mariadb-server','mariadb-client','mariadb-client-core'])assert.equal(absentComponent({id,package:packageName},files),null);
 }
 assert.equal(absentComponent({id:'CVE-2026-44172',package:'libmariadb3'},files),null,'Connector/C defects stay open');
});
test('October SSH findings distinguish client, authentication server and subsystem',()=>{
 for(const id of ['CVE-2026-106553','CVE-2026-106555']){
  for(const pkg of ['openssh-client','openssh-sftp-server']){
   const item={id,package:pkg};assert.match(absentComponent(item,['/.','/usr/bin/ssh','/usr/lib/openssh/sftp-server']),/sshd server/);
   for(const p of ['/usr/sbin/sshd','/usr/lib/openssh/sshd-auth','/usr/lib/openssh/sshd-session'])assert.equal(absentComponent(item,[...files,p]),null);
  }
  assert.equal(absentComponent({id,package:'openssh-server'},files),null);
 }
 const item={id:'CVE-2026-106583',package:'openssh-server'};assert.match(absentComponent(item,['/.','/usr/sbin/sshd']),/client command-line/);
 assert.equal(absentComponent(item,['/.','/usr/bin/ssh']),null);assert.equal(absentComponent({...item,package:'openssh-client'},files),null);
});
test('Python SAX advisory never exempts the binding package or an included binding',()=>{
 const item={id:'CVE-2026-74860',package:'libxml2'};
 assert.match(absentComponent(item,['/.','/usr/lib/libxml2.so.2']),/Python SAX/);
 assert.equal(absentComponent({...item,package:'python3-libxml2'},files),null);
 for(const name of ['/usr/lib/python3/dist-packages/libxml2mod.so','/opt/libxml2.py'])assert.equal(absentComponent(item,[...files,name]),null);
 assert.equal(absentComponent({...item,id:'CVE-2026-86138'},files),null);
});
test('mount-specific review covers an unrelated binary sibling, not the affected packages',()=>{
 const item={id:'CVE-2026-76642',package:'libuuid1'};
 assert.match(absentComponent(item,files),/mount/);
 for(const packageName of ['mount','libmount1'])assert.equal(absentComponent({...item,package:packageName},files),null);
 assert.equal(absentComponent(item,[...files,'/usr/lib/libmount.so.1']),null);
 assert.equal(absentComponent(item,[...files,'/usr/bin/mount']),null);
});
test('nsenter is reviewed separately from libmount and requires its absence',()=>{
 const item={id:'CVE-2026-78408',package:'libmount1'};
 assert.match(absentComponent(item,['/.','/usr/lib/libmount.so.1']),/nsenter/);
 assert.equal(absentComponent({...item,package:'util-linux'},files),null);
 assert.equal(absentComponent(item,[...files,'/usr/bin/nsenter']),null);
});
test('CLI-only defects do not exempt the client or CLI binary',()=>{
 assert.match(absentComponent({id:'CVE-2026-60002',package:'openssh-server'},['/.','/usr/sbin/sshd']),/client/);
 assert.equal(absentComponent({id:'CVE-2026-60002',package:'openssh-client'},files),null);
 assert.match(absentComponent({id:'CVE-2026-60002',package:'openssh-server'},['/.','/etc/ssh','/usr/sbin/sshd']),/client/);
 assert.equal(absentComponent({id:'CVE-2026-60002',package:'openssh-server'},[...files,'/usr/bin/ssh']),null);
 assert.equal(absentComponent({id:'CVE-2025-69720',package:'ncurses-bin'},files),null);
 assert.match(absentComponent({id:'CVE-2025-69720',package:'libtinfo6'},files),/infocmp/);
});
test('unknown CVEs, missing evidence and malformed paths never qualify',()=>{
 assert.equal(absentComponent({id:'CVE-2026-00000',package:'libuuid1'},files),null);
 for(const bad of [null,[],['/usr'],['relative','/usr']])assert.equal(absentComponent({id:'CVE-2026-76642',package:'libuuid1'},bad),null);
});
test('homed and Archive::Tar reviews preserve actual component packages',()=>{
 assert.match(absentComponent({id:'CVE-2026-16742',package:'libsystemd0'},files),/homed/);
 for(const packageName of ['systemd','libsystemd-shared','systemd-cryptsetup','libnss-systemd']){
  assert.match(absentComponent({id:'CVE-2026-16742',package:packageName},files),/homed/);
  assert.equal(absentComponent({id:'CVE-2026-16742',package:packageName},[...files,'/usr/lib/systemd/systemd-homed']),null);
 }
 assert.equal(absentComponent({id:'CVE-2026-16742',package:'systemd-homed'},files),null);
 assert.equal(absentComponent({id:'CVE-2026-16742',package:'libsystemd0'},[...files,'/usr/lib/systemd/systemd-homed']),null);
 assert.match(absentComponent({id:'CVE-2026-9538',package:'perl-base'},files),/Archive::Tar/);
 assert.equal(absentComponent({id:'CVE-2026-9538',package:'perl-modules-5.40'},files),null);
 assert.equal(absentComponent({id:'CVE-2026-9538',package:'perl-base'},[...files,'/usr/share/perl/Archive/Tar.pm']),null);
});
test('curl upstream distinguishes the tool from the library for two exact advisories',()=>{
 const cli={id:'CVE-2026-12064',package:'libcurl4t64'};
 assert.match(absentComponent(cli,['/.','/usr/lib/libcurl.so.4']),/CLI/);
 assert.equal(absentComponent({...cli,package:'curl'},['/.','/usr/bin/curl']),null);
 assert.equal(absentComponent(cli,['/.','/usr/bin/curl']),null);
 assert.equal(absentComponent({...cli,id:'CVE-2026-8286'},['/.','/usr/lib/libcurl.so.4']),null);
 const lib={id:'CVE-2026-6276',package:'curl'};
 assert.match(absentComponent(lib,['/.','/usr/bin/curl']),/easy-handle/);
 assert.equal(absentComponent({...lib,package:'libcurl4t64'},['/.','/usr/lib/libcurl.so.4']),null);
 assert.equal(absentComponent(lib,['/.','/usr/lib/libcurl.so.4']),null);
 const proxy={id:'CVE-2026-8927',package:'curl'};
 assert.match(absentComponent(proxy,['/.','/usr/bin/curl']),/environment-proxy/);
 assert.equal(absentComponent({...proxy,package:'libcurl4t64'},['/.','/usr/lib/libcurl.so.4']),null);
 assert.equal(absentComponent(proxy,['/.','/usr/lib/libcurl.so.4']),null);
});

test('SQLite and minimal shadow evidence cannot create sibling decisions', () => {
 const lib = '/usr/lib/x86_64-linux-gnu/libsqlite3.so.';
 for (const [id,pkg,files,other,command] of [
  ['CVE-2026-119586','libsqlite3-0',[lib+'0',lib+'3.54.1'],'sqlite3','/usr/bin/sqlite3'],
  ['CVE-2026-150246','login.defs',['/etc/login.defs','/usr/share/doc/login.defs/copyright'],'passwd','/usr/sbin/usermod']
 ]) {
  const item = {id,package:pkg,type:'debian'};
  const evidence = binaryScopeEvidence(item,files);
  assert.equal(evidence.checkSeparately,command);
  assert.equal(evidence.status,undefined);
  assert.equal(absentComponent(item,files),null);
  for (const change of [{type:'other'},{id:'other'},{package:other}]) {
   assert.equal(binaryScopeEvidence({...item,...change},files),null);
  }
  for (const bad of [null,[],files.slice(1),[...files,command],[...files,files[0]],
   [...files,'/usr/share/doc/libsqlite3-0/../sqlite3'],[...files,'/opt/unknown']]) {
   assert.equal(binaryScopeEvidence(item,bad),null);
  }
 }
});

test('KDC evidence keeps the real Kerberos library under review for library changes', () => {
 const base = '/usr/lib/x86_64-linux-gnu/';
 const provider = [base+'libkrb5.so.3',base+'libkrb5.so.3.3'];
 const other = [base+'libkrb5support.so.0',base+'libkrb5support.so.0.1'];
 const alpine = ['/usr/lib/libkrb5.so.3','/usr/lib/libkrb5.so.3.3','/usr/lib/krb5/plugins/kdb/db2.so'];
 for (const id of ['CVE-2026-137717','CVE-2026-131918','CVE-2026-144713','CVE-2026-144714']) {
  const kdc = ['CVE-2026-137717','CVE-2026-131918'].includes(id);
  const a = {type:'alpine',package:'krb5-libs',id};
  assert.equal(Boolean(binaryScopeEvidence(a,alpine)),kdc);
  assert.equal(binaryScopeEvidence(a,[...alpine,'/usr/sbin/krb5kdc']),null);
  for (const type of ['ubuntu','debian']) {
   const i = {type,package:'libkrb5support0',id};
   const evidence = binaryScopeEvidence(i,other);
   assert.equal(evidence.checkSeparately,kdc ? 'krb5kdc' : 'libkrb5.so.3');
   assert.equal(Boolean(binaryScopeEvidence({...i,package:'libkrb5-3'},provider)),kdc);
   assert.equal(binaryScopeEvidence({...i,package:'krb5-kdc'},other),null);
   assert.equal(absentComponent(i,other),null);
   for (const extra of ['/usr/sbin/krb5kdc',...provider,other[0],'/usr/lib/../sbin/tool']) {
    assert.equal(binaryScopeEvidence(i,[...other,extra]),null);
   }
   for (const sample of [[],[other[1]],provider,alpine]) assert.equal(binaryScopeEvidence(i,sample),null);
   assert.equal(binaryScopeEvidence({...i,type:'alpine'},other),null);
   assert.equal(binaryScopeEvidence({...i,id:'CVE-2026-144715'},other),null);
  }
 }
});

test('Alpine SQLite shell evidence rejects the executable and unexpected package contents', () => {
 const item = {id:'CVE-2026-119586',type:'alpine',package:'sqlite-libs'};
 for (const version of ['3.53.4','3.54.1']) {
  const files = ['/usr/lib/libsqlite3.so.0','/usr/lib/libsqlite3.so.'+version];
  assert.equal(binaryScopeEvidence(item,files).checkSeparately,'/usr/bin/sqlite3');
  assert.equal(absentComponent(item,files),null);
  for (const patch of [{type:'debian'},{package:'sqlite'},{id:'CVE-2026-119373'}]) {
   assert.equal(binaryScopeEvidence({...item,...patch},files),null);
  }
  for (const bad of [[files[0]],[...files,'/usr/bin/sqlite3'],[files[0],files[0]],
   [files[0],'/usr/lib/libsqlite3.so.3.54.2']]) assert.equal(binaryScopeEvidence(item,bad),null);
 }
});

test('Debian GCC split evidence keeps the C++ library and compiled callers separate', () => {
 const item = {id:'CVE-2026-114690', type:'debian', installed:'14.2.0-19', scope:'runtime-image'};
 for (const [pkg, file] of [['gcc-14-base', '/usr/share/doc/gcc-14-base/copyright'],
                           ['libgcc-s1', '/usr/lib/x86_64-linux-gnu/libgcc_s.so.1']]) {
  const row = {...item, package:pkg};
  const paths = ['/.', '/usr', file];
  assert.equal(binaryScopeEvidence(row, paths).component, 'libstdc++-v3/include/parallel/search.h');
  assert.equal(absentComponent(row, paths), null);
  for (const change of [{type:'ubuntu'}, {installed:'14.2.0-19+dhi1'}, {package:'libstdc++6'},
                         {scope:'host-dpkg'}, {id:'CVE-2026-99999'}]) {
   assert.equal(binaryScopeEvidence({...row, ...change}, paths), null);
  }
  for (const changed of [[], ['/usr'], paths.concat(file), paths.concat('/usr/bin/g++'),
                         paths.concat('/usr/lib/x86_64-linux-gnu/libstdc++.so.6')]) {
   assert.equal(binaryScopeEvidence(row, changed), null);
  }
 }
});
