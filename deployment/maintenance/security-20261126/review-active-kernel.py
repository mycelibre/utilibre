"""Exact reviews for the separately scanned, actually booted Linux image."""
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
out=Path(sys.argv[1]);assert out.is_absolute() and not out.exists();out.mkdir(mode=0o700)
kernel=os.uname().release
assert kernel in ('6.12.117+deb13-cloud-amd64','6.12.118+deb13-cloud-amd64')
release=kernel.split('+')[0]
boot=Path('/proc/sys/kernel/random/boot_id').read_text().strip()
scan=read(ROOT.parent/'security.json');queue=read(ROOT.parent/'security-queue.json')
assert scan['status']=='checked' and queue['status']=='current' and queue['scanDate']==scan['completedAt']
source=next(x for x in scan['sources'] if x['scope']=='host-running-kernel')
assert source['status']=='checked' and source['binding']['release']==kernel and source['binding']['bootId']==boot
config=Path('/boot')/('config-'+kernel);text=config.read_text()
assert sha(config)==source['binding']['configSha256']
assert sha(Path('/boot')/('vmlinuz-'+kernel))==source['binding']['imageSha256']
now=dt.datetime.now(dt.timezone.utc)
assert dt.timedelta(0)<=now-dt.datetime.fromisoformat(source['scannedAt'].replace('Z','+00:00'))<dt.timedelta(hours=1)
old=read(ROOT/'kernel-boundaries/release.json');ns=read(ROOT/'user-namespaces/release.json')
files={**old['files'],ns['policy']:ns['policySha256']}
for name,digest in files.items():
 p=Path(name);assert sha(p)==digest and p.stat().st_uid==0 and not p.stat().st_mode&0o022
loaded={l.split()[0] for l in Path('/proc/modules').read_text().splitlines()}
assert not loaded&set(old['disabledModules'])
for name in old['disabledModules']:
 output=subprocess.check_output(['modprobe','--dry-run','--verbose',name],text=True)
 assert 'install /bin/false' in output and not any(l.startswith('insmod ') and '/'+name+'.ko' in l for l in output.splitlines())
for name,value in [('kernel/core_pattern','|/bin/false'),('fs/suid_dumpable','0'),('kernel/unprivileged_userns_clone','0')]:
 assert (Path('/proc/sys')/name).read_text().strip()==value
mounted={l.split()[2] for l in Path('/proc/mounts').read_text().splitlines()}
fstab=json.loads(subprocess.check_output(['findmnt','--fstab','--json','-o','FSTYPE']))
assert not mounted&{'nfs','nfs4','cifs','smb3','xfs','9p','ceph','afs'}
assert not {x['fstype'] for x in fstab['filesystems']}&{'nfs','nfs4','cifs','smb3','xfs','9p','ceph','afs'}
spec=importlib.util.spec_from_file_location('boundaries',HERE/'harden-user-namespaces.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
fresh=module.inspect_boundaries();assert module.unprivileged_probe().returncode!=0
subprocess.run(['unshare','--net','true'],check=True,capture_output=True)
conditions={}
absent={'CVE-2013-7445':'DRM','CVE-2019-19449':'F2FS_FS','CVE-2019-19814':'F2FS_FS',
 'CVE-2024-21803':'BT','CVE-2024-21963':'AMD_IOMMU','CVE-2026-46279':'MEM_ALLOC_PROFILING','CVE-2026-72042':'IPMI_HANDLER'}
for advisory,symbol in absent.items():
 assert '# CONFIG_'+symbol+' is not set' in text
 conditions[advisory]=('not-affected','Affected '+symbol+' code is not compiled in this exact cloud kernel.')
assert os.uname().machine=='x86_64'
for advisory,arch in [('CVE-2026-23102','arm64'),('CVE-2026-31568','s390')]:
 conditions[advisory]=('not-affected','Affected '+arch+' code is absent from this x86_64 kernel.')
assert not list((Path('/lib/modules')/kernel).rglob('ath12k*.ko*'))
assert 'CONFIG_ATH12K=m' not in text and 'CONFIG_ATH12K=y' not in text
conditions['CVE-2024-58015']=('not-affected','The ath12k driver is absent both as built-in code and as a loadable module.')
for advisory,modules in [('CVE-2026-89675',['nfsd']),('CVE-2026-98118',['netfs']),('CVE-2026-99679',['nfsd','xfs']),('CVE-2026-99748',['ksmbd'])]:
 assert set(modules)<=set(old['disabledModules'])
 conditions[advisory]=('mitigated','Affected '+', '.join(modules)+' modules are unloaded and blocked by persistent root-owned install-deny plus empty softdep rules. Fresh modprobe simulations deny loading; no relevant mounts or fstab entries. Root can change this policy; reassess before enabling these services. Kernel code is not declared patched.')
conditions['CVE-2021-3864']=('mitigated','The relative core output path is disabled: persistent core_pattern=|/bin/false and suid_dumpable=0 are active. No process memory is written to a service working directory. Underlying kernel code is not declared patched.')
cpu=read(ROOT/'kernel-primary/operator-cpu-review.json')
assert cpu['reportedByOperator']=='Epyc 7502P' and cpu['family']=='EPYC 7002' and cpu['status']=='not-affected'
conditions['CVE-2026-0004']=('not-affected','Operator-supplied EPYC 7502P is in the 7002 family, outside the affected products in AMD-SB-3055. This specific advisory does not need the BIOS version. Physical model is operator-attested, not exposed through the QEMU CPU mask; reassess on host migration.')
pci=ROOT/'kernel-primary'/('pci-sysfs-v'+release+'.c');x86=ROOT/'kernel-primary'/('pci-x86-v'+release+'.h')
body=pci.read_text();guard=body[body.index('#ifdef HAVE_PCI_LEGACY'):body.index('#endif /* HAVE_PCI_LEGACY */')]
assert all(x in guard for x in ('pci_write_legacy_io','pci_mmap_legacy_io','pci_mmap_legacy_mem'))
assert 'HAVE_PCI_LEGACY' not in x86.read_text()
assert not list(Path('/sys/devices').glob('**/legacy_io')) and not list(Path('/sys/devices').glob('**/legacy_mem'))
conditions['CVE-2026-90315']=('not-affected','Exact upstream '+release+' PCI legacy handlers are guarded by HAVE_PCI_LEGACY, absent in the x86 header. No legacy_io/legacy_mem sysfs entries exist. This is code/architecture attribution, not a lockdown-policy repair.')
for advisory,condition in {
 'CVE-2021-3847':'Existing overlay backing mounts are not nosuid; unprivileged processes cannot create a new overlay mount.',
 'CVE-2026-98364':'No current network namespace has XFRM policies; workloads cannot configure policies or delete links with NET_ADMIN.',
 'CVE-2026-99709':'All network namespaces have IPv4/IPv6 fragment thresholds below 1 GiB; workloads cannot raise them or create privileged TUN setups.'}.items():
 conditions[advisory]=('mitigated',condition+' Persistent userns_clone=0 denies unprivileged user/network namespaces. Only the initial user namespace exists; all workloads lack SYS_ADMIN/NET_ADMIN and have read-only /proc/sys. These are verified exposure mitigations; kernel code is not declared patched.')
proof={'date':now.isoformat(),'passed':True,'kernel':kernel,'bootId':boot,'configSha256':sha(config),
 'sourceBinding':source['binding'],'files':files,'disabledModules':old['disabledModules'],'namespaceBoundaries':fresh,
 'cpuAttestationSha256':sha(ROOT/'kernel-primary/operator-cpu-review.json'),'pciSourceSha256':sha(pci),'x86HeaderSha256':sha(x86)}
(out/'proof.json').write_text(json.dumps(proof,indent=2)+'\n')
decisions=[]
for item in queue['items']:
 if item['scope']!='host-running-kernel' or item['id'] not in conditions:continue
 assert item['severity']=='HIGH' and item['artifact']=='host-running-kernel@sha256:'+source['sha256']
 assert item['package']==source['binding']['package'] and item['installed']==source['binding']['installed']
 primary=ROOT/'kernel-primary'/(item['id']+'.json');assert primary.exists()
 status,reason=conditions[item['id']]
 reason+=f" Verified boot {boot}, kernel {kernel}. Fresh boundary proof SHA256 {sha(out/'proof.json')}; CNA record SHA256 {sha(primary)}. Reassess on boot, hardware, capability, mount or network-policy changes. Raw finding retained."
 assert len(reason)<=1200
 decisions.append({'key':item['key'],'status':status,'reason':reason,'expiresAt':(now+dt.timedelta(days=7)).isoformat()})
assert len(decisions)==20
assert Path('/proc/sys/kernel/random/boot_id').read_text().strip()==boot
(out/'review.json').write_text(json.dumps({'schemaVersion':1,'scanDate':scan['completedAt'],'decisions':decisions},indent=2)+'\n')
print(json.dumps({'kernel':kernel,'notAffected':12,'mitigated':8,'proposal':str(out/'review.json'),'applied':False}))
