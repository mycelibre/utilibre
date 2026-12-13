"""Reuse native consumer fixtures with disposable databases and no provider requests."""
import datetime
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import subprocess
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'security-20261122'
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/runtime-bookworm')
REPO=HERE.parents[2]
key=sys.argv[1];out=ROOT/'vendor-debian'/key
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def fixture_subnet(number):
    chosen=ipaddress.ip_network(f'10.254.{number}.0/28')
    ids=subprocess.check_output(['docker','network','ls','-q'],text=True).split()
    networks=json.loads(subprocess.check_output(['docker','network','inspect',*ids]))
    used=[ipaddress.ip_network(c['Subnet']) for n in networks for c in (n['IPAM']['Config'] or []) if c.get('Subnet')]
    used += [ipaddress.ip_network(r['dst']) for r in json.loads(subprocess.check_output(['ip','-j','route'])) if r.get('dst') not in (None,'default')]
    assert not any(n.version==chosen.version and n.overlaps(chosen) for n in used),'Fixture subnet overlaps a current network/route'
    return str(chosen)
b=read(out/'build.json');scope=read(out/'scope.json');assert b['passed'] and scope['passed']
assert not (out/'application.json').exists()
node='/root/.nvm/versions/node/v24.22.3/bin/node'
code='';args=[];original=None
if key=='community-rssbridge':
    subprocess.run(['python3',str(HERE/'runtime.py'),'bookworm','check',key],check=True)
    raise SystemExit(0)
if key in ('community-uptime-kuma','gathio-postgres'):
    original=OLD.parent/'openssl-bookworm-followup/app-checks.mjs';code=original.read_text()
    short='kuma' if key=='community-uptime-kuma' else 'gathio'
    code=code.replace("const dir='/var/lib/utilibre-maintenance/openssl-bookworm-followup-20261012',here=new URL('.',import.meta.url).pathname;",
        'const dir='+json.dumps(str(ROOT))+',here='+json.dumps(str(original.parent)+'/')+';')
    code=code.replace("JSON.parse(fs.readFileSync(here+'specs.json'))",json.dumps([{'key':short,'candidate':b['candidate']}]))
    code=code.replace("const out=dir+'/images/'+s.key,build=",'const out='+json.dumps(str(out))+',build=')
    args=[short]
    if short=='gathio':
        fixture=out/'sdk-fixture';fixture.mkdir()
        subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','2','-keyout',str(fixture/'key.pem'),
            '-out',str(fixture/'cert.pem'),'-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost'],check=True,capture_output=True)
        code=code.replace('src=/var/lib/utilibre-maintenance/closure-followup-20261012/curl-fixture,dst=/fixture,readonly',
                          'src='+str(fixture)+',dst=/fixture,readonly')
elif key in ('community-rallly','wishlist-app'):
    short='rallly' if key=='community-rallly' else 'wishlist'
    original=OLD.parent/('openssl-bookworm-followup/'+short+'-check.mjs');code=original.read_text()
    code=code.replace("'/var/lib/utilibre-maintenance/openssl-bookworm-followup-20261012/images/"+short+"'",json.dumps(str(out)))
    code=code.replace("'../../../portal/node_modules/playwright-core/index.mjs'",json.dumps((REPO/'portal/node_modules/playwright-core/index.mjs').as_uri()))
    subnet=fixture_subnet(242 if short=='rallly' else 243)
    old="docker('network','create','--internal',network);";assert code.count(old)==1
    code=code.replace(old,"docker('network','create','--internal','--subnet',"+json.dumps(subnet)+",network);")
    if short=='rallly':
        code=code.replace(" page.on('request',r=>", " await context.route('**/*',route=>{const u=new URL(route.request().url());if(['http:','https:'].includes(u.protocol)&&u.origin!==base){outside.add(u.origin);return route.abort();}return route.continue();});\n page.on('request',r=>")
elif key=='expanded-actual':
    original=OLD.parent/'security-20261028/check-actual.mjs';code=original.read_text()
    start=code.index("const root='/var/lib/");end=code.index(',b=JSON.parse',start)
    code=code[:start]+'const root='+json.dumps(str(out))+code[end:]
    code=code.replace("root+'/app.json'","root+'/application.json'")
elif key=='expanded-resume':
    original=OLD.parent/'security-20261028/check-zod-resume.mjs';code=original.read_text()
    code=code.replace("'/var/lib/utilibre-maintenance/security-20261028/zod/resume'",json.dumps(str(out)))
    fixture=REPO/'deployment/expanded/check-resume-account-export.mjs'
    digest=sha(fixture);assert digest=='f69cf61d4b3b567075c40bc3653158f665efd8b2f25617d9210ad1e8de32d9e0'
    native=fixture.read_text();old="docker('network', 'create', '--internal', network);";assert native.count(old)==1
    native=native.replace(old,"docker('network', 'create', '--internal', '--subnet', "+json.dumps(fixture_subnet(244))+", network);")
    old="'../../portal/node_modules/playwright-core/index.mjs'";assert native.count(old)==1
    native=native.replace(old,json.dumps((REPO/'portal/node_modules/playwright-core/index.mjs').as_uri()))
    adapted=out/'resume-export-fixture.mjs';assert not adapted.exists();adapted.write_text(native)
    code=code.replace("'deployment/expanded/check-resume-account-export.mjs'",json.dumps(str(adapted)))
    code=code.replace(digest,sha(adapted))
    (out/'resume-fixture-adapter.json').write_text(json.dumps({'originalSha256':digest,'adapterSha256':sha(adapted),
        'changes':['explicit overlap-checked isolated subnet','absolute unchanged Playwright import'],'nativeAssertionsUnchanged':True},indent=2)+'\n')
elif key=='pack-cryptpad-cryptpad':
    original=OLD.parent/'releases-20261111/check-cryptpad-migration.mjs';code=original.read_text()
    code=code.replace("const runtimeImage='sha256:ce2467088bf841400262efc8e995cdd28812e59c6a917e7ddcc05092dd33c1bc';",'const runtimeImage='+json.dumps(b['imageId'])+';')
    code=code.replace("await mkdtemp('/var/lib/utilibre-maintenance/held-upgrades-20261111/cryptpad/native-')",
                      'await mkdtemp('+json.dumps(str(out/'native-'))+')')
else:raise ValueError(key)
assert code and code!=original.read_text()
adapter=out/'native-app.mjs';adapter.write_text(code)
with (out/'native-app.log').open('wb') as log:
    subprocess.run([node,str(adapter),*args],check=True,stdout=log,stderr=log,cwd=REPO,timeout=900)
if key=='pack-cryptpad-cryptpad':
    files=list(out.glob('native-*/result.json'));assert len(files)==1
    native=read(files[0]);assert native['completed'] and native['disposableStateRemoved']
    (out/'application.json').write_text(json.dumps({'passed':True,'date':datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'imageId':b['imageId'],'base':b['base'],'native':native,'fixtureSha256':sha(original),'productionChanged':False},indent=2)+'\n')
else:
    native=read(out/'application.json');assert native['passed'] and native['imageId']==b['imageId']
print(key+': retained native application fixture passed')
