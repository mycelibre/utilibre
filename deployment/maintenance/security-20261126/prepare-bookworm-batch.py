"""Await full source tests, then build and check eight isolated consumers."""
import json
import os
from pathlib import Path
import subprocess
import time

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
built=ROOT/'zstd-bookworm-build/results/built.json'
deadline=time.monotonic()+3600
while not built.exists():
    assert time.monotonic()<deadline,'Full source build has not passed'
    time.sleep(5)
for mode in ('prepare','publish'):
    subprocess.run(['python3',str(HERE/'publish-source.py'),'zstd-bookworm',mode],check=True)
subprocess.run(['python3',str(HERE/'select-bookworm.py')],check=True)
inputs=json.loads((HERE/'runtime-bookworm-inputs.json').read_text());work=ROOT/'runtime-bookworm'
results=[]
for row in inputs['rows']:
    key=row['key'];out=work/'vendor-debian'/key;out.mkdir(parents=True,exist_ok=True)
    commands=[('prepare',['runtime.py','bookworm','prepare',key]),('scope',['runtime.py','bookworm','scope',key]),
              ('abi',['check-zstd-abi.py',key]),('application',['check-bookworm.py',key]),
              ('scan',['scan-candidate.py',str(out.relative_to(ROOT))])]
    try:
        for step,(script,*args) in commands:
            with (out/('run-'+step+'.log')).open('wb') as log:
                subprocess.run(['python3',str(HERE/script),*args],check=True,stdout=log,stderr=log,timeout=1200)
        results.append({'key':key,'passed':True});print(key+': all candidate gates passed',flush=True)
    except subprocess.SubprocessError:
        results.append({'key':key,'passed':False,'step':step});print(key+': held after '+step+' failure',flush=True)
    (work/'preparation.json').write_text(json.dumps({'rows':results,'deployed':False},indent=2)+'\n')
