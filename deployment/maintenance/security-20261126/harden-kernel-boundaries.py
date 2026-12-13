"""Disable unused file-server modules and discard privileged process core dumps."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import resource
import subprocess
import tempfile

os.umask(0o077)
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/kernel-boundaries')
assert not ROOT.exists();ROOT.mkdir()
modules={'nfsd','ksmbd','netfs','xfs'}
loaded=lambda:{l.split()[0] for l in Path('/proc/modules').read_text().splitlines()}
assert not modules&loaded()
mounted={l.split()[2] for l in Path('/proc/mounts').read_text().splitlines()}
fstab=json.loads(subprocess.check_output(['findmnt','--fstab','--json','-o','FSTYPE']))
assert not mounted&{'nfs','nfs4','cifs','smb3','xfs','9p','ceph','afs'}
assert not {r['fstype'] for r in fstab['filesystems']}&{'nfs','nfs4','cifs','smb3','xfs','9p','ceph','afs'}
paths=[Path('/etc/modprobe.d/00-utilibre-unused-filesystems.conf'),Path('/etc/sysctl.d/90-utilibre-no-core.conf')]
assert not any(p.exists() for p in paths)
core=Path('/proc/sys/kernel/core_pattern');suid=Path('/proc/sys/fs/suid_dumpable')
before={'core_pattern':core.read_text().strip(),'suid_dumpable':suid.read_text().strip(),
        'loadedModules':sorted(loaded()),'mountedTypes':sorted(mounted),'createdFiles':[str(p) for p in paths]}
(ROOT/'before.json').write_text(json.dumps(before,indent=2)+'\n')
try:
    text='# Unused on this VM; re-evaluate before enabling network file services.\n'
    # An explicit empty softdep keeps kmod's inherited softdep entries from
    # bypassing the install command. Harmless prerequisites may still load.
    text+=''.join('blacklist '+n+'\ninstall '+n+' /bin/false\nsoftdep '+n+' pre:\n' for n in sorted(modules))
    paths[0].write_text(text);paths[0].chmod(0o644)
    paths[1].write_text('# Do not write process memory into service working directories.\nkernel.core_pattern = |/bin/false\nfs.suid_dumpable = 0\n');paths[1].chmod(0o644)
    for name in sorted(modules):
        output=subprocess.check_output(['modprobe','--dry-run','--verbose',name],text=True)
        assert 'install /bin/false' in output,name
        assert not any('/'+name+'.ko' in line and line.startswith('insmod ') for line in output.splitlines()),name
    subprocess.run(['sysctl','-p',str(paths[1])],check=True,capture_output=True)
    assert core.read_text().strip()=='|/bin/false' and suid.read_text().strip()=='0'
    with tempfile.TemporaryDirectory(prefix='utilibre-synthetic-core-') as directory:
        os.chown(directory,65534,65534)
        def nobody():
            os.setgroups([]);os.setgid(65534);os.setuid(65534)
            resource.setrlimit(resource.RLIMIT_CORE,(1024*1024,1024*1024))
        result=subprocess.run(['/usr/bin/python3','-c','import os,signal;os.kill(os.getpid(),signal.SIGSEGV)'],
            cwd=directory,preexec_fn=nobody,env={'PATH':'/usr/bin:/bin'},capture_output=True,timeout=15)
        assert result.returncode==-11 and not list(Path(directory).iterdir())
    assert not modules&loaded()
    proof={'passed':True,'date':datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'kernel':os.uname().release,'disabledModules':sorted(modules),'moduleLoadSimulationBlocked':True,
        'noRelevantMountsOrFstabEntries':True,'corePattern':'|/bin/false','suidDumpable':0,
        'syntheticUnprivilegedCrashProducedNoCore':True,
        'files':{str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths},
        'limitation':'Mitigates the unused module and relative core-dump paths only; does not patch kernel code, disable user namespaces, or cover physical hypervisor firmware.'}
    (ROOT/'release.json').write_text(json.dumps(proof,indent=2)+'\n')
except BaseException:
    core.write_text(before['core_pattern']+'\n');suid.write_text(before['suid_dumpable']+'\n')
    for p in paths:
        if p.exists():p.unlink()
    raise
print('Unused NFS/SMB/network-filesystem/XFS module loading blocked; synthetic core-dump discard verified')
