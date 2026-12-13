"""Review only proven absent components and the tested narrow mitigations."""
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess

os.umask(0o077)
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
read=lambda p:json.loads(Path(p).read_text())
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
proof=read(ROOT/'kernel-boundaries/release.json');assert proof['passed']
kernel=os.uname().release;assert kernel==proof['kernel']
config=Path('/boot')/('config-'+kernel);text=config.read_text()
for p,digest in proof['files'].items():assert sha(p)==digest and Path(p).stat().st_uid==0 and not Path(p).stat().st_mode&0o022
loaded={l.split()[0] for l in Path('/proc/modules').read_text().splitlines()}
assert not loaded&set(proof['disabledModules'])
assert Path('/proc/sys/kernel/core_pattern').read_text().strip()=='|/bin/false'
assert Path('/proc/sys/fs/suid_dumpable').read_text().strip()=='0'
for name in proof['disabledModules']:
    output=subprocess.check_output(['modprobe','--dry-run','--verbose',name],text=True)
    assert 'install /bin/false' in output and not any(l.startswith('insmod ') and '/'+name+'.ko' in l for l in output.splitlines())
absent={
    'CVE-2013-7445':'DRM','CVE-2019-19449':'F2FS_FS','CVE-2019-19814':'F2FS_FS',
    'CVE-2024-21803':'BT','CVE-2024-21963':'AMD_IOMMU','CVE-2026-46279':'MEM_ALLOC_PROFILING',
    'CVE-2026-72042':'IPMI_HANDLER'}
conditions={}
for advisory,symbol in absent.items():
    assert '# CONFIG_'+symbol+' is not set' in text
    conditions[advisory]=('not-affected','The affected '+symbol+' subsystem is not compiled into this exact running cloud kernel.')
assert os.uname().machine=='x86_64'
for advisory,arch in [('CVE-2026-23102','arm64'),('CVE-2026-31568','s390')]:
    conditions[advisory]=('not-affected','The affected '+arch+' architecture code is absent from the running x86_64 kernel.')
assert not list((Path('/lib/modules')/kernel).rglob('ath12k*.ko*'))
assert 'CONFIG_ATH12K=m' not in text and 'CONFIG_ATH12K=y' not in text
conditions['CVE-2024-58015']=('not-affected','The affected ath12k driver is neither built in nor present as a loadable module in this exact cloud kernel.')
for advisory,modules in [('CVE-2026-89675',['nfsd']),('CVE-2026-98118',['netfs']),('CVE-2026-99679',['nfsd','xfs']),('CVE-2026-99748',['ksmbd'])]:
    assert set(modules)<=set(proof['disabledModules'])
    conditions[advisory]=('mitigated','Affected '+', '.join(modules)+' modules are unloaded. Root-owned persistent modprobe rules block their loading, including inherited softdep handling; fresh dry-run checks confirm the deny command. No relevant mounted filesystems or fstab entries were found. Root can deliberately change this policy; reassess before enabling these services.')
conditions['CVE-2021-3864']=('mitigated','The relative core-dump output path is disabled: core_pattern is |/bin/false and suid_dumpable is 0, persisted in root-owned sysctl configuration. A synthetic unprivileged crashing process with core dumps enabled produced no core file. The underlying kernel implementation is not declared patched.')
cpu=read(ROOT/'kernel-primary/operator-cpu-review.json')
assert cpu['reportedByOperator']=='Epyc 7502P' and cpu['family']=='EPYC 7002' and cpu['status']=='not-affected'
conditions['CVE-2026-0004']=('not-affected','The operator identifies the physical CPU as EPYC 7502P (7002 family). AMD-SB-3055 lists affected EPYC 8005/9005 and Embedded 2005/9005, explicitly omitting products believed unaffected. AMD product specifications identify 7502P as 7002. This conclusion relies on the operator-supplied model; reassess on host migration. Firmware version is not needed for this specific advisory. Source URLs and operator attestation are in kernel-primary/operator-cpu-review.json.')
pci=(ROOT/'kernel-primary/pci-sysfs-v6.12.117.c').read_text()
guard=pci[pci.index('#ifdef HAVE_PCI_LEGACY'):pci.index('#endif /* HAVE_PCI_LEGACY */')]
assert all(x in guard for x in ('pci_write_legacy_io','pci_mmap_legacy_io','pci_mmap_legacy_mem'))
assert 'HAVE_PCI_LEGACY' not in (ROOT/'kernel-primary/pci-x86-v6.12.117.h').read_text()
assert not list(Path('/sys/devices').glob('**/legacy_io')) and not list(Path('/sys/devices').glob('**/legacy_mem'))
conditions['CVE-2026-90315']=('not-affected','The vulnerable PCI legacy handlers are inside HAVE_PCI_LEGACY in the exact 6.12.117 upstream source. The x86 PCI header does not define that macro, and this live VM exposes no legacy_io or legacy_mem sysfs files. This is an architecture/exposed-code review, not a claim that disabling lockdown repairs the issue.')
ns=read(ROOT/'user-namespaces/release.json');assert ns['passed'] and ns['kernel']==kernel
assert sha(ns['policy'])==ns['policySha256'] and Path('/proc/sys/kernel/unprivileged_userns_clone').read_text().strip()=='0'
spec=importlib.util.spec_from_file_location('namespace_boundaries',Path(__file__).with_name('harden-user-namespaces.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
fresh=module.inspect_boundaries();assert module.unprivileged_probe().returncode!=0
(ROOT/'user-namespaces/review-boundaries.json').write_text(json.dumps(fresh,indent=2)+'\n')
for advisory,condition in {
    'CVE-2021-3847':'Existing overlay backing mounts are not nosuid, and unprivileged processes cannot create a new overlay mount.',
    'CVE-2026-98364':'All current network namespaces have no XFRM policies; workloads cannot configure policies or delete links with NET_ADMIN.',
    'CVE-2026-99709':'All current network namespaces have IPv4/IPv6 fragment limits below 1 GiB; workloads cannot raise them or create a privileged TUN setup.'}.items():
    conditions[advisory]=('mitigated',condition+' Persistent userns_clone=0 blocks new unprivileged user/network namespaces; no existing noninitial user namespace was found. All containers lack SYS_ADMIN/NET_ADMIN and have read-only /proc/sys. Before/after unprivileged probes, privileged namespace creation, and native PDF export passed. Kernel code remains unpatched. Reassess before capability, namespace, mount or network-policy changes. Proof SHA256 '+sha(ROOT/'user-namespaces/release.json')+'.')
queue=read(ROOT.parent/'security-queue.json');scan=read(ROOT.parent/'security.json')
assert queue['status']=='current' and scan['status']=='checked' and queue['scanDate']==scan['completedAt']
now=dt.datetime.now(dt.timezone.utc);assert now-dt.datetime.fromisoformat(scan['completedAt'].replace('Z','+00:00'))<dt.timedelta(days=1)
decisions=[]
for r in queue['items']:
    if r['scope']!='host-os' or r['artifact']!='host-dpkg' or r['package']!='linux-libc-dev' or r['status']!='needs-review' or r['id'] not in conditions:continue
    assert r['severity']=='HIGH'
    primary=ROOT/'kernel-primary'/(r['id']+'.json');assert primary.exists()
    status,condition=conditions[r['id']]
    reason=(condition+f" Verified running kernel {kernel}; config SHA256 {sha(config)}. "
        f"Boundary proof SHA256 {sha(ROOT/'kernel-boundaries/release.json')}; CNA record SHA256 {sha(primary)}. "
        'Scope: this VM; physical CPU review uses the operator model only. Seven-day expiry; reassess on boot kernel or boundary changes. Raw finding retained.')
    decisions.append({'key':r['key'],'status':status,'reason':reason,'expiresAt':(now+dt.timedelta(days=7)).isoformat()})
assert len(decisions)==20,len(decisions)
output=ROOT/'kernel-boundaries/review.json';assert not output.exists()
output.write_text(json.dumps({'schemaVersion':1,'scanDate':scan['completedAt'],'decisions':decisions},indent=2)+'\n')
print('Prepared twelve exact not-affected and eight narrowly mitigated kernel reviews; kernel code is not declared fully patched')
