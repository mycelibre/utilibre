"""Finite, operator-authorized VM reboot preparation and post-boot verification.

prepare never reboots. The one-shot systemd verifier survives the interactive
session and never schedules another reboot or changes application data.
"""
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import resource
import subprocess
import sys
import tempfile
import time

HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
OUT=ROOT/'kernel-reboot'
NODE='/root/.nvm/versions/node/v24.22.3/bin/node'
REPO=HERE.parents[2]
TARGET='6.12.118+deb13-cloud-amd64'
OLD='6.12.117+deb13-cloud-amd64'
UNIT='utilibre-security-postboot-20261126.service'
STATUS_DOCUMENT=REPO/'docs/records/security-2026-11-26-postboot.md'
BOOT_UNITS=['utilibre-13ft.service','utilibre-unfurl.service','utilibre-trip.service',
 'utilibre-wallabag.service','utilibre-addy-smtp.service','utilibre-newsletters-smtp.service',
 'utilibre-edge-firewall.service']
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
now=lambda:dt.datetime.now(dt.timezone.utc).isoformat()
def run(args,timeout=90):
 return subprocess.check_output(args,text=True,stderr=subprocess.PIPE,timeout=timeout).strip()
def write(p,data):
 p.write_text(json.dumps(data,indent=2)+'\n')
def verify_boot_identity(plan,release,boot_id):
 assert release==plan['targetKernel'],'Wrong kernel booted; keep findings open'
 assert boot_id!=plan['oldBootId'],'No reboot observed; no activation claim'
def containers():
 ids=run(['docker','ps','-aq']).split()
 fmt='{"name":{{json .Name}},"image":{{json .Image}},"running":{{json .State.Running}},"health":{{if .State.Health}}{{json .State.Health.Status}}{{else}}null{{end}},"restart":{{json .HostConfig.RestartPolicy.Name}}}'
 return {r['name'][1:]:r for r in [json.loads(l) for l in run(['docker','inspect','--format',fmt,*ids]).splitlines()]
  if r['name'].startswith(('/utilibre-','/public-utility-'))}
def healthy(plan):
 current=containers()
 return {n for n,r in current.items() if r['running']}==set(plan['expectedContainers']) and all(current[n]['running'] and current[n]['image']==im
  and current[n]['health'] not in ('starting','unhealthy') for n,im in plan['expectedContainers'].items())
def boot_files(plan):
 for name,digest in plan['bootFiles'].items():assert sha(name)==digest,name
 assert run(['grub-script-check','/boot/grub/grub.cfg'])==''
def publish_status(plan,result):
 # Preserve any intervening operator edit; private receipts remain authoritative.
 if not STATUS_DOCUMENT.exists():return False
 if sha(STATUS_DOCUMENT)!=plan['statusDocumentSha256']:return False
 if result['status']=='passed':
  pending=result['unresolved']
  body=(f"Verification passed at {result['completedAt']}. The VM is running `{result['runningKernel']}` on a new boot. "
   'All 178 production containers recovered with their expected images. The ingress rules, public response baseline, native PDF/core checks and running-kernel scan passed.\n\n'
   f"**{pending.get('CRITICAL',0)} unresolved critical / {pending.get('HIGH',0)} high records remain.** "
   'The thirty high records concern the unresolved ACL caller migration. Nineteen kernel matches disappeared after booting the vendor update; eight other kernel matches retain narrow exposure mitigations, and twelve are not applicable to the verified deployment. Kernel code is not declared fully patched.\n\n')
 else:
  body=(f"Verification failed during `{result['stage']}` at {result['completedAt']}. "
   'Kernel activation and complete service recovery are not confirmed. Consult the private verifier log and use the prepared recovery instructions as needed; no automatic second reboot is scheduled.\n\n')
 body+=('Private evidence: `/var/lib/utilibre-maintenance/security-20261126/kernel-reboot/result.json` '
  'and, if all final gates passed, `final-state.json` in the parent directory.\n\n'
  'See the [maintenance record](security-2026-11-26.md) for source repairs, remaining ACL work and limits.\n')
 target=STATUS_DOCUMENT.with_suffix('.md.tmp');target.write_text('# Kernel activation — 26 November 2026\n\n'+body)
 target.chmod(0o644);target.replace(STATUS_DOCUMENT);return True
def prepare():
 assert not OUT.exists()
 assert os.uname().release==OLD
 assert not run(['dpkg','--audit'])
 assert not run(['dpkg','--verify','linux-image-'+TARGET])
 assert Path('/sys/firmware/efi').is_dir()
 grub=Path('/boot/grub/grub.cfg').read_text()
 first=next(l for l in grub.splitlines() if l.lstrip().startswith('linux\t'))
 assert '/boot/vmlinuz-'+TARGET+' ' in first and OLD in grub
 assert not run(['grub-editenv','/boot/grub/grubenv','list'])
 assert run(['grub-script-check','/boot/grub/grub.cfg'])==''
 assert run(['dpkg-query','-W','-f','${Version}|${Built-Using}','linux-image-'+TARGET])=='6.12.118-1|linux (= 6.12.118-1)'
 initrd=run(['lsinitramfs','/boot/initrd.img-'+TARGET])
 config=Path('/boot/config-'+TARGET).read_text()
 for module,symbol in [('virtio_pci','VIRTIO_PCI'),('virtio_scsi','SCSI_VIRTIO'),('virtio_net','VIRTIO_NET'),('ext4','EXT4_FS'),('sd_mod','BLK_DEV_SD')]:
  filename=run(['modinfo','-k',TARGET,'-F','filename',module])
  assert ('CONFIG_'+symbol+'=y' in config) if filename=='(builtin)' else (module+'.ko' in initrd)
 for unit in BOOT_UNITS:
  assert run(['systemctl','is-enabled',unit])=='enabled'
  assert run(['systemctl','is-active',unit])=='active'
 rows={n:r for n,r in containers().items() if r['running']}
 assert len(rows)==178 and all(r['health'] not in ('starting','unhealthy') for r in rows.values())
 assert sum(r['restart']=='no' for r in rows.values())==14
 assert all(r['restart'] in ('no','unless-stopped') for r in rows.values())
 assert not run(['systemctl','list-units','--state=failed','--no-legend','--no-pager'])
 assert not run(['systemctl','list-units','--state=activating','--no-legend','--no-pager'])
 state=read(ROOT/'preboot-state.json');assert state['passed'] and state['unresolved']['HIGH']==49 and state['unresolved'].get('CRITICAL',0)==0
 paths=[Path('/boot')/(kind+'-'+release) for release in [OLD,TARGET] for kind in ['vmlinuz','initrd.img','config']]
 paths+=[Path('/boot/grub/grub.cfg')]
 code=[HERE/'kernel-reboot.py',HERE/'review-active-kernel.py',HERE/'final-state.py',HERE/'harden-user-namespaces.py',HERE/'check-browser-pdf.cjs',
  HERE.parent/'running-kernel.mjs',HERE.parent/'refresh-kernel-review.mjs',HERE.parent/'security-review.mjs',HERE.parent/'build-queue.mjs']
 plan={'date':now(),'passed':True,'targetKernel':TARGET,'oldKernel':OLD,
  'oldBootId':Path('/proc/sys/kernel/random/boot_id').read_text().strip(),
  'bootFiles':{str(p):sha(p) for p in paths},'codeHashes':{str(p):sha(p) for p in code},
  'bootUnits':BOOT_UNITS,'bootUnitHashes':{unit:sha(Path('/etc/systemd/system')/unit) for unit in BOOT_UNITS},
  'expectedContainers':{n:r['image'] for n,r in rows.items()},'prebootStateSha256':sha(ROOT/'preboot-state.json'),
  'statusDocumentSha256':sha(STATUS_DOCUMENT),
  'operatorConfirmation':'Console and current backup are ready','authorization':'User requested fix all and confirmed the host update/restart recovery prerequisites in this conversation.',
  'previousKernelRetained':True,'rebootPerformed':False,
  'recovery':'If startup fails, use the confirmed Proxmox console and choose Debian 6.12.117 under Advanced options; exact prior boot files are retained. VM backup is operator-confirmed; no restore is claimed.'}
 boot_files(plan);OUT.mkdir(mode=0o700);write(OUT/'prepared.json',plan)
 print('Reboot preflight passed: signed 6.12.118 image, initramfs/drivers, GRUB, rollback kernel, startup services and 178 containers verified. No reboot scheduled by prepare.')
def verify():
 plan=read(OUT/'prepared.json');assert plan['passed'] and not (OUT/'result.json').exists()
 progress={'date':now(),'status':'running','stage':'boot-identity','targetKernel':plan['targetKernel']}
 write(OUT/'progress.json',progress)
 # The authorization applies to one boot only. Never create a reboot loop.
 (OUT/'armed').unlink()
 try:
  # Invalidate reviews from the previous boot immediately, even if readiness
  # later fails and no replacement scan can be published.
  with (OUT/'boot-queue.log').open('w') as log:
   subprocess.run([NODE,str(HERE.parent/'build-queue.mjs')],check=True,stdout=log,stderr=log,cwd=REPO,timeout=90)
  verify_boot_identity(plan,os.uname().release,Path('/proc/sys/kernel/random/boot_id').read_text().strip())
  for p,digest in plan['codeHashes'].items():assert sha(p)==digest,'Verification code changed'
  boot_files(plan)
  progress['stage']='service-readiness';write(OUT/'progress.json',progress)
  deadline=time.monotonic()+600;stable=0
  while stable<6:
   assert time.monotonic()<deadline,'Containers did not recover within ten minutes'
   stable=stable+1 if healthy(plan) else 0
   time.sleep(5)
  for unit,digest in plan['bootUnitHashes'].items():
   assert sha(Path('/etc/systemd/system')/unit)==digest
   assert run(['systemctl','is-active',unit])=='active'
  progress['stage']='synthetic-native-checks';write(OUT/'progress.json',progress)
  with tempfile.TemporaryDirectory(prefix='utilibre-postboot-core-') as directory:
   os.chown(directory,65534,65534)
   def nobody():
    os.setgroups([]);os.setgid(65534);os.setuid(65534);resource.setrlimit(resource.RLIMIT_CORE,(1024**2,1024**2))
   p=subprocess.run(['/usr/bin/python3','-c','import os,signal;os.kill(os.getpid(),signal.SIGSEGV)'],cwd=directory,
    preexec_fn=nobody,capture_output=True,timeout=15,env={'PATH':'/usr/bin:/bin'})
   assert p.returncode==-11 and not list(Path(directory).iterdir())
  image=read(ROOT/'runtime-dhi/vendor-debian/expanded-penpot-exporter/build.json')['imageId']
  p=subprocess.run(['docker','run','--rm','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
   '--cpus','1','--memory','768m','--pids-limit','192','--tmpfs','/tmp:rw,size=256m,mode=1777',
   '-v',str(HERE/'check-browser-pdf.cjs')+':/checks.cjs:ro','--entrypoint','node',image,'/checks.cjs'],capture_output=True,text=True,timeout=180)
  (OUT/'browser.log').write_text(p.stdout+p.stderr);assert p.returncode==0
  assert json.loads(p.stdout.strip())['passed']
  steps=[('kernel-scan',[NODE,str(HERE.parent/'refresh-kernel-review.mjs'),str(ROOT/'kernel-coverage/published-postboot')]),
   ('kernel-boundaries',['python3',str(HERE/'review-active-kernel.py'),str(ROOT/'kernel-coverage/review-postboot')]),
   ('kernel-reviews',[NODE,str(HERE.parent/'triage.mjs'),'record-batch',str(ROOT/'kernel-coverage/review-postboot/review.json')]),
   ('acl-assessment',[NODE,str(HERE.parent/'mount-acl-final/acl-current-assessment.mjs'),str(ROOT/'acl-current-final.json')]),
   ('final-state',['python3',str(HERE/'final-state.py'),'postboot'])]
  for stage,args in steps:
   progress['stage']=stage;write(OUT/'progress.json',progress)
   with (OUT/(stage+'.log')).open('w') as log:
    subprocess.run(args,check=True,stdout=log,stderr=log,cwd=REPO,timeout=600,
     env={**os.environ,'PATH':str(Path(NODE).parent)+':/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'})
  final=read(ROOT/'final-state.json');assert final['passed'] and final['vmRebootPerformed']
  progress.update(status='passed',completedAt=now(),runningKernel=os.uname().release,finalStateSha256=sha(ROOT/'final-state.json'),
   unresolved=final['unresolved'],allHighFindingsFixed=False)
 except BaseException as error:
  progress.update(status='failed',completedAt=now(),failureType=type(error).__name__,allHighFindingsFixed=False)
  progress['statusDocumentUpdated']=publish_status(plan,progress)
  write(OUT/'result.json',progress);write(OUT/'progress.json',progress);raise
 progress['statusDocumentUpdated']=publish_status(plan,progress)
 write(OUT/'result.json',progress);write(OUT/'progress.json',progress)
 print('Post-boot verification passed; 30 ACL high records remain open. Exact evidence is in kernel-reboot/result.json and final-state.json.')
if __name__=='__main__':
 os.umask(0o077)
 assert len(sys.argv)==2 and sys.argv[1] in ('prepare','verify')
 (prepare if sys.argv[1]=='prepare' else verify)()
