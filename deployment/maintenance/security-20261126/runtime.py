"""Finite adapters to the retained build, scope, native test, and release gates."""
import hashlib
import json
import os
from pathlib import Path
import sys

os.umask(0o077)
HERE = Path(__file__).resolve().parent
OLD = HERE.parent/'security-20261122'
ROOT = Path('/var/lib/utilibre-maintenance/security-20261126')
variant, mode, *args = sys.argv[1:]
assert variant in ('normal','fips','bookworm','distroless','dhi','admin')
names={'prepare':'prepare-debian.py','scope':'scope-debian.py','check':'check-debian.py',
       'check-extra':'check-debian-extra.py','tls':'check-openssl-tls.py',
       'regression':'check-openssl-regressions.py','fips':'check-openssl-fips.py','release':'release-debian.py',
       'dhi-app':'check-dhi-apps.py'}
assert mode in names
if variant=='distroless' and mode=='check': names['check']='check-yopass.py'
work=ROOT/('runtime-'+variant)
manifest=HERE/('runtime-'+variant+'-inputs.json')
inputs=json.loads(manifest.read_text())
sys.path.insert(0,str(OLD))
from adapter_scope import relocate_directory
original=OLD/names[mode]
code=relocate_directory(original.read_text(),OLD)
for old in ('/var/lib/utilibre-maintenance/security-20261122/openssl-fips-runtime',
            '/var/lib/utilibre-maintenance/security-20261122/openssl-runtime',
            '/var/lib/utilibre-maintenance/security-20261122/dhi-successors',
            '/var/lib/utilibre-maintenance/security-20261122'):
    code=code.replace(old,str(work))
for name in ('debian-inputs.json','openssl-runtime-inputs.json','openssl-fips-runtime-inputs.json','dhi-successor-inputs.json'):
    code=code.replace("HERE / '"+name+"'",'Path('+repr(str(manifest))+')')
    code=code.replace("HERE/'"+name+"'",'Path('+repr(str(manifest))+')')

def replace(old,new):
    global code
    assert code.count(old)==1,(mode,old[:80],code.count(old))
    code=code.replace(old,new)

if mode=='prepare':
    # prepare-debian embeds a JavaScript URL; preserve its original recipe
    # directory while selecting the new manifest by an absolute path.
    replace('new URL("debian-inputs.json",here)', 'new URL('+json.dumps(manifest.as_uri())+')')
    checks='''  if(s.packages.libzstd1){
   const fixture='''+json.dumps(str(ROOT/'fixtures/zstd-native'))+''';
   const receipt=JSON.parse(fs.readFileSync('''+json.dumps(str(ROOT/'fixtures/zstd-native.json'))+'''));
   assert.equal(sha(fs.readFileSync(fixture)),receipt.binarySha256);
   const text=docker('run','--rm',...limits,'--user','65534:65534','-v',fixture+':/native:ro','--entrypoint','/native',image);
   assert.equal(text,'ZSTD_NATIVE_PASSED roundtrip-stream-reuse-dictionary-truncated-invalid-empty');checks+=7;
  }
  if(s.packages.libssl3t64){
   const fixture=root+'/fixtures/openssl';
   assert.equal(sha(fs.readFileSync(fixture)),inputs.nativeFixture.cliSha256);
   const script=new URL('../openssl-bookworm-followup/native-crypto.sh',here).pathname;
   assert.equal(sha(fs.readFileSync(script)),inputs.nativeFixture.cryptoSha256);
   const result=docker('run','--rm',...limits,'--user','65534:65534','--tmpfs','/tmp:rw,size=16m,mode=1777','-v',fixture+':/native/openssl:ro','-v',script+':/native.sh:ro','-e','PATH=/native:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin','--entrypoint','sh',image,'/native.sh');
   assert.equal(result,'OPENSSL_NATIVE_RSA_ECDSA_TAMPER_AES_PBKDF2_RANDOM_PROVIDERS_PASSED');checks+=8;
  }
'''
    replace("checks='''  if(s.packages.libc6){",'checks='+repr(checks)+"+'''  if(s.packages.libc6){")
    if variant=='fips':
        replace('code=code.replace(needle,checks+needle)',
            """code=code.replace(needle,checks+needle)
assert code.count('&& test -z')==1
# dpkg --set-selections (called by apt-mark) normalizes one pre-existing
# zlib Priority field from 'required' to 'optional'. Preserve that unrelated
# administrative field exactly; package names, versions, files and security
# metadata are never rewritten by this correction.
priority = "from pathlib import Path;p=Path('/var/lib/dpkg/status');n=chr(10);s=p.read_text();parts=s.split(n*2);matches=[i for i,b in enumerate(parts) if b.startswith('Package: zlib1g'+n)];assert len(matches)==1;i=matches[0];assert parts[i].count(n+'Priority: optional'+n)==1;parts[i]=parts[i].replace(n+'Priority: optional'+n,n+'Priority: required'+n);p.write_text((n*2).join(parts))"
command = '&& apt-mark hold libssl-dev libssl3t64 openssl && python3 -c ' + \"'\" + priority.replace(\"'\", \"'\\\"'\\\"'\") + \"'\" + ' && test -z'
code=code.replace('&& test -z', command)
""")
if mode=='regression':
    replace("source = ROOT.parent / 'openssl-build-v2'", 'source = Path('+repr(inputs['sourceBuildDirectory'])+')')
if variant=='distroless' and mode=='check':
    replace("packages['libc6']['installed'] == build['packages']['libc6']['installed']", "packages['libssl3t64']['installed'] == build['packages']['libssl3t64']['installed']")
    code=code.replace('signed libc6 payload and its two status.d records','reviewed SSL and Zstandard payloads and their four status.d records')
    full=json.loads((work/'vendor-debian/community-yopass/full-scope.json').read_text())
    assert full['passed'] and full['allUnrelatedImageFilesUnchanged'] and full['noShellOrPackageManagerAdded']
    replace("code = original.read_text()", """code = original.read_text()
# Explicit, independently overlap-checked subnet for this disposable fixture.
import ipaddress
chosen=ipaddress.ip_network('10.254.241.0/28')
network_ids=subprocess.check_output(['docker','network','ls','-q'],text=True).split()
networks=json.loads(subprocess.check_output(['docker','network','inspect',*network_ids]))
used=[ipaddress.ip_network(c['Subnet']) for net in networks for c in (net['IPAM']['Config'] or []) if c.get('Subnet')]
used += [ipaddress.ip_network(r['dst']) for r in json.loads(subprocess.check_output(['ip','-j','route'])) if r.get('dst') not in (None,'default')]
assert not any(n.version==chosen.version and n.overlaps(chosen) for n in used)
needle=\"docker(['network','create','--internal',name]);\"
assert code.count(needle)==1
code=code.replace(needle,\"docker(['network','create','--internal','--subnet','10.254.241.0/28',name]);\")
""")
if variant in ('distroless','admin') and mode=='tls':
    # Reuse the previously verified stdin-based client, since this image has no shell.
    source=(OLD/'distroless-openssl.py').read_text()
    fragment=source[source.index("        before = \"\"\"p = run([*prefix"):source.index("        replace(before, after)",source.index("        before = \"\"\"p = run([*prefix"))]
    conversion={}
    exec('if True:\n'+fragment,conversion)
    replace(conversion['before'],conversion['after'])
if mode=='fips':
    code=code.replace("('3.5.7+ak-fips' if phase == 'before' else '3.5.9+ak-fips')", "'3.5.9+ak-fips'")
if mode=='check-extra':
    code=code.replace("tag = 'utilibre-grist:1.7.21-libc-20261122'", "tag = 'utilibre-grist:1.7.21-native-20261126'")
    if variant=='dhi':
        replace("elif key == 'expanded-penpot-backend':", "elif key == 'expanded-penpot-exporter':")
        replace('"for(const role of [\'backend\'])"', '"for(const role of [\'exporter\'])"')
        replace("checks = ['System/private raster output parity, native codec set, TTF/OTF/WOFF/WOFF2 roundtrips']", "checks = ['System/private raster output parity and codec inventory; native font rendering checked separately']")
if mode=='release':
    import subprocess
    subprocess.run(['python3',str(HERE/'approve-runtime.py'),'verify',variant,args[-1]],check=True)
    # Count only sockets owned by the selected TURN process. Other host-network
    # services can use the same ephemeral port range.
    replace('code = original.read_text()', '''code = original.read_text()
assert code.count('import {boundRelaySockets}')==1
code=code.replace('import {boundRelaySockets}','import {boundRelaySockets,ownedRelaySocketCount}')
assert code.count("assert.equal(boundRelaySockets(tables,get('min-port'),get('max-port')),0,")==1
code=code.replace("assert.equal(boundRelaySockets(tables,get('min-port'),get('max-port')),0,", "assert.equal(ownedRelaySocketCount(x.State.Pid,get('min-port'),get('max-port')),0,")
code=code.replace(" const tables=['udp','udp6','tcp','tcp6'].map(t=>docker('exec',x.Name,'cat','/proc/net/'+t));",'')
''')
adapter=work/('run-'+mode+('-v2' if mode=='check-extra' and variant=='normal' else '')+'.py')
if adapter.exists(): assert adapter.read_text()==code,'Preserve completed recipe'
else: adapter.write_text(code)
sys.argv=[str(adapter),*args]
exec(compile(code,str(adapter),'exec'),{'__file__':str(adapter),'__name__':'__main__'})
