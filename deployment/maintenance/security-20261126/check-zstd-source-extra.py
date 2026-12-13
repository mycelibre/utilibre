"""Run the upstream optional block skipped by an unset shell test variable."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import time

os.umask(0o077)
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/zstd-bookworm-build')
source=ROOT/'scratch/src';results=ROOT/'results'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
deadline=time.monotonic()+1200
while not (results/'built.json').exists():
    assert time.monotonic()<deadline,'Full build has not completed'
    time.sleep(5)
built=json.loads((results/'built.json').read_text());assert built['passed']
out=ROOT/'supplemental';assert not out.exists();out.mkdir();out.chmod(0o755)
fixture=out/'fixture';fixture.mkdir();fixture.chmod(0o755)
for name in ['libzstd1','zstd']:
    deb=results/(name+'_'+built['candidateVersion']+'_amd64.deb')
    assert sha(deb)==built['artifacts'][deb.name]
    subprocess.run(['dpkg-deb','-x',str(deb),str(fixture)],check=True,capture_output=True)
tools=fixture/'tools';tools.mkdir();tools.chmod(0o755);shutil.copy2(source/'tests/datagen',tools/'datagen')
text=(source/'tests/playTests.sh').read_text()
start=text.index('if [ "$ZSTD_LIB_EXCLUDE_COMPRESSORS_DFAST_AND_UP" -ne "1" ]; then')
end=text.index('\nprintln "\\n===>  zstd asyncio tests "',start)
block=text[start:end]
assert block.count('should not cause compressed size regression')==3
script=out/'optional-block.sh'
script.write_text('set -euo pipefail\nexport ZSTD_LIB_EXCLUDE_COMPRESSORS_DFAST_AND_UP=0\nprintln() { printf "%b\\n" "$*"; }\n'+block+'\nprintf "Three upstream compression comparisons passed\\n"\n')
script.chmod(0o644)
compiler=subprocess.check_output(['docker','image','inspect','--format','{{.Id}}','utilibre-zstd-builder:bookworm-20261126'],text=True).strip()
p=subprocess.run(['docker','run','--rm','--network','none','--read-only','--cap-drop','ALL',
    '--security-opt','no-new-privileges','--user','65534:65534','--cpus','1','--memory','1g','--memory-swap','1g',
    '--pids-limit','64','--log-driver','none','--tmpfs','/tmp:rw,nosuid,nodev,size=16m,mode=1777',
    '-v',str(fixture)+':/fixture:ro','-v',str(script)+':/optional-block.sh:ro',
    '-e','PATH=/fixture/usr/bin:/fixture/tools:/usr/bin:/bin',
    '-e','LD_LIBRARY_PATH=/fixture/usr/lib/x86_64-linux-gnu',
    '--entrypoint','bash',compiler,'/optional-block.sh'],capture_output=True,text=True,timeout=180)
(out/'run.log').write_text(p.stdout+p.stderr);assert p.returncode==0,p.stderr
assert 'Three upstream compression comparisons passed' in p.stdout
proof={'passed':True,'sourceBuildSha256':sha(results/'built.json'),'nativePackages':{n:d for n,d in built['artifacts'].items() if n.endswith('.deb')},
    'upstreamScriptSha256':sha(source/'tests/playTests.sh'),'verbatimBlockSha256':hashlib.sha256(block.encode()).hexdigest(),
    'scriptSha256':sha(script),'datagenSha256':sha(tools/'datagen'),'compiler':compiler,
    'checks':['level 16 long-distance compression size','level 19 long-distance compression size','level 19 window-log 23 long-distance compression size'],
    'network':'none','productionChanged':False,'reason':'The vendor script uses an unset numeric option; its omitted block is rerun verbatim with the ordinary all-compressors value 0 against final packages.'}
(results/'supplemental-native.json').write_text(json.dumps(proof,indent=2)+'\n')
print('Three otherwise skipped upstream compression comparisons passed against the final native packages')
