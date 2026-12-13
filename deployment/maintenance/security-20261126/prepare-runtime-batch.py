"""Prepare finite candidates sequentially; failures stay isolated and block release."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
variant=sys.argv[1]
assert variant in ('normal','fips')
built=ROOT/('openssl-'+variant)/'openssl-build/built.json'
deadline=time.monotonic()+7200
while not built.exists():
    assert time.monotonic()<deadline,'Native source build did not complete'
    time.sleep(5)
manifest=HERE/('runtime-'+variant+'-inputs.json')
if not manifest.exists():subprocess.run(['python3',str(HERE/'select-runtime.py'),variant],check=True)
inputs=json.loads(manifest.read_text())
work=ROOT/('runtime-'+variant)
standard={'identity-server','pack-forms-app','linkding-linkding','galene-turn-turn',
    'trip-app','records-candlr','13ft-app','unfurl-app','beaverhabits-app',
    'services-freshrss','community-rssbridge','priviblur-priviblur','expanded-breezewiki','services-rsshub'}
results=[]
for row in inputs['rows']:
    key=row['key'];out=work/'vendor-debian'/key;out.mkdir(parents=True,exist_ok=True)
    steps=[('prepare','build.json'),('scope','scope.json'),
           ('check' if key in standard else 'check-extra','application.json'),
           ('tls','native-tls.json'),('regression','upstream-regression.json')]
    if variant=='fips':steps.append(('fips','fips-native.json'))
    try:
        for mode,evidence in steps:
            if (out/evidence).exists():
                assert json.loads((out/evidence).read_text())['passed'];continue
            with (out/('run-'+mode+'.log')).open('wb') as log:
                subprocess.run(['python3',str(HERE/'runtime.py'),variant,mode,key],
                               check=True,stdout=log,stderr=log,timeout=1200)
        if not (out/'scan-gate.json').exists():
            with (out/'run-scan.log').open('wb') as log:
                subprocess.run(['python3',str(HERE/'scan-candidate.py'),str(out.relative_to(ROOT))],
                               check=True,stdout=log,stderr=log,timeout=400)
        results.append({'key':key,'passed':True,'deployed':False})
        print(key+': all candidate checks passed; not deployed',flush=True)
    except (subprocess.SubprocessError,AssertionError) as error:
        results.append({'key':key,'passed':False,'step':mode,'error':str(error),'deployed':False})
        print(key+': held after '+mode+' failure; diagnostic retained',flush=True)
    (work/'preparation.json').write_text(json.dumps({'variant':variant,'rows':results,'deployed':False},indent=2)+'\n')
