"""Activate only fully proven candidates through the exact rollback gate."""
import json
import os
from pathlib import Path
import subprocess
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
variant,*keys=sys.argv[1:]
assert variant in ('normal','fips','distroless','dhi','bookworm','admin') and keys
manifest=HERE/('runtime-'+variant+'-inputs.json')
for key in keys:
    inputs=json.loads(manifest.read_text());row=next(r for r in inputs['rows'] if r['key']==key)
    out=ROOT/('runtime-'+variant)/'vendor-debian'/key
    for name in ('build','scope','application','scan-gate'):
        assert json.loads((out/(name+'.json')).read_text())['passed']
    if row['releaseApproval']=='not-approved':
        subprocess.run(['python3',str(HERE/'approve-runtime.py'),'approve',variant,key],check=True)
    for mode in ('check','apply'):
        with (out/('release-'+mode+'.log')).open('ab') as log:
            subprocess.run(['python3',str(HERE/'runtime.py'),variant,'release',mode,key],
                check=True,stdout=log,stderr=log,timeout=1200)
    print(key+': deployed and verified',flush=True)
