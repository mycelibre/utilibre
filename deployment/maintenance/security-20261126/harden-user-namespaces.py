"""Close unprivileged namespace paths, with native compatibility and rollback."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/user-namespaces')
SETTING=Path('/proc/sys/kernel/unprivileged_userns_clone')
POLICY=Path('/etc/sysctl.d/91-utilibre-user-namespaces.conf')
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def containers():
    ids=subprocess.check_output(['docker','ps','-q'],text=True).split()
    return json.loads(subprocess.check_output(['docker','inspect',*ids]))
def inventory(rows):
    return {x['Name']:{'id':x['Id'],'image':x['Image']} for x in rows
            if x['Name'].startswith('/utilibre-')}
def inspect_boundaries():
    rows=containers(); nets={}; namespaces=set()
    for entry in Path('/proc').iterdir():
        if not entry.name.isdigit():continue
        try:namespaces.add(str((entry/'ns/user').readlink()))
        except FileNotFoundError:pass
    assert namespaces=={str(Path('/proc/1/ns/user').readlink())},namespaces
    for x in rows:
        pid=x['State']['Pid']; host=x['HostConfig']
        status=dict(l.split(':',1) for l in Path(f'/proc/{pid}/status').read_text().splitlines() if ':' in l)
        assert not host['Privileged'] and not int(status['CapBnd'].strip(),16)&((1<<21)|(1<<12)),x['Name']
        assert '/proc/sys' in host.get('ReadonlyPaths',[]),x['Name']
        nets.setdefault(str(Path(f'/proc/{pid}/ns/net').readlink()),pid)
    nets.setdefault(str(Path('/proc/1/ns/net').readlink()),1)
    thresholds=[]
    for inode,pid in nets.items():
        policy=subprocess.check_output(['nsenter','-t',str(pid),'-n','ip','xfrm','policy'],text=True)
        assert not policy.strip(),'Existing XFRM policy requires a separate reachability review'
        values=[int(v) for v in subprocess.check_output(['nsenter','-t',str(pid),'-n','sysctl','-n',
            'net.ipv4.ipfrag_high_thresh','net.ipv6.ip6frag_high_thresh'],text=True).split()]
        assert len(values)==2 and all(0<v<2**30 for v in values)
        thresholds.append({'namespace':inode,'ipv4':values[0],'ipv6':values[1]})
    # The existing overlay layers live on the VM's ordinary, root-owned
    # containerd storage. Check the actual mount topology without reading data.
    base=Path('/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots')
    mounts=[];layers=set();overlay_count=0
    for line in Path('/proc/1/mountinfo').read_text().splitlines():
        left,right=line.split(' - ',1); a=left.split(); b=right.split()
        mounts.append((a[4],a[5].split(',')))
        if b[0]!='overlay':continue
        overlay_count+=1
        for opt in b[2].split(','):
            if not opt.startswith(('lowerdir=','upperdir=')):continue
            for value in opt.split('=',1)[1].split(':'):
                if not value.startswith('/'):
                    assert re.fullmatch(r'\d+/fs',value),value
                    value=str(base/value)
                assert value.startswith(str(base)+'/') and Path(value).is_dir(),value
                layers.add(value)
    assert overlay_count>=178 and layers
    for value in layers:
        candidates=[(p,opts) for p,opts in mounts if value==p or value.startswith(p.rstrip('/')+'/')]
        mount,opts=max(candidates,key=lambda x:len(x[0]));assert 'nosuid' not in opts,(value,mount)
    assert base.stat().st_uid==0 and not base.stat().st_mode&0o022
    return {'containers':inventory(rows),'allContainersLackSysAdminAndNetAdmin':True,
        'allContainerProcSysReadOnly':True,'onlyInitialUserNamespace':True,'noXfrmPolicies':True,
        'fragmentThresholds':thresholds,'overlayMounts':overlay_count,
        'overlayBackingPaths':len(layers),'noNosuidOverlayBackingMounts':True}
def nobody():
    os.setgroups([]);os.setgid(65534);os.setuid(65534)
def unprivileged_probe():
    return subprocess.run(['unshare','--user','--map-root-user','--net','true'],
        preexec_fn=nobody,capture_output=True,text=True,timeout=15)
def browser_probe():
    result=subprocess.run(['docker','run','--rm','--network','none','--read-only','--cap-drop','ALL',
        '--security-opt','no-new-privileges','--cpus','1','--memory','768m','--pids-limit','192',
        '--tmpfs','/tmp:rw,size=256m,mode=1777','-v',str(HERE/'check-browser-pdf.cjs')+':/checks.cjs:ro',
        '--entrypoint','node','utilibre-security-expanded-penpot-exporter:20261126','/checks.cjs'],
        capture_output=True,text=True,timeout=180)
    (ROOT/'browser-after.log').write_text(result.stdout+result.stderr)
    assert result.returncode==0,result.stderr
    proof=json.loads(result.stdout.strip());assert proof['passed'] and proof['existingBrowserSandboxModeUnchanged']
    return proof
if __name__=='__main__':
    assert not ROOT.exists() and not POLICY.exists()
    assert SETTING.read_text().strip()=='1'
    before=inspect_boundaries()
    assert unprivileged_probe().returncode==0,'Before probe must establish the currently permitted operation'
    ROOT.mkdir();(ROOT/'before.json').write_text(json.dumps(before,indent=2)+'\n')
    try:
        POLICY.write_text('# No application requires unprivileged user namespaces on this VM.\n# Reassess before enabling rootless containers or browser userns sandboxes.\nkernel.unprivileged_userns_clone = 0\n')
        POLICY.chmod(0o644)
        subprocess.run(['sysctl','-p',str(POLICY)],check=True,capture_output=True)
        assert SETTING.read_text().strip()=='0'
        p=unprivileged_probe();assert p.returncode!=0 and 'Operation not permitted' in p.stderr
        subprocess.run(['unshare','--net','true'],check=True,capture_output=True,timeout=15)
        browser=browser_probe()
        after=inspect_boundaries();assert before['containers']==after['containers']
        proof={'passed':True,'date':dt.datetime.now(dt.timezone.utc).isoformat(),'kernel':os.uname().release,
            'policy':str(POLICY),'policySha256':sha(POLICY),'unprivilegedUserNamespaces':0,
            'unprivilegedProbeBlocked':True,'privilegedNetworkNamespaceProbePassed':True,
            'browser':browser,'boundaries':after,'productionContainersUnchanged':True,
            'limitation':'Exposure mitigation only; kernel code remains unpatched. Reassess before namespace, capability, overlay mount or fragment-threshold changes.'}
        (ROOT/'release.json').write_text(json.dumps(proof,indent=2)+'\n')
    except BaseException:
        SETTING.write_text('1\n')
        if POLICY.exists():POLICY.unlink()
        raise
    print('Unprivileged namespace creation blocked; privileged namespaces and native PDF export passed; production containers unchanged')
