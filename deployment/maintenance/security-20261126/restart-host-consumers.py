"""Use the confirmed host maintenance window for scoped library-consumer restarts."""
import datetime
import json
import os
from pathlib import Path
import subprocess
import sys

os.umask(0o077)
HERE=Path(__file__).resolve().parent
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126')
out=ROOT/'host-openssl'
assert sys.argv[1:]==['--maintenance-window-confirmed']
assert json.loads((out/'release.json').read_text())['operatorWindowConfirmed']
receipt=out/'restart-services.json';assert not receipt.exists()
run=lambda a:subprocess.check_output(a,text=True,stderr=subprocess.PIPE,timeout=180).strip()
names=sorted({n for i in json.loads((ROOT/'before-security.json').read_text())['images'] for n in i['containers']})
def fleet():
    data=json.loads(run(['docker','inspect',*names]))
    return {x['Name']:{'id':x['Id'],'image':x['Image'],'running':x['State']['Running']} for x in data}
def addresses():
    data=json.loads(run(['ip','-j','address','show','dev','eth0']))
    return sorted((a['family'],a['local'],a['prefixlen']) for n in data for a in n['addr_info'])
before=fleet();assert all(r['running'] for r in before.values())
address_before=addresses();boot=Path('/proc/sys/kernel/random/boot_id').read_text().strip()
# This Codex session is outside the user manager. Only its idle manager/PAM
# and bus processes may be restarted as part of user@0.service.
assert '/session-' in Path('/proc/self/cgroup').read_text()
manager=Path('/sys/fs/cgroup/user.slice/user-0.slice/user@0.service')
allowed={'systemd','(sd-pam)','dbus-daemon','dbus-broker','dbus-broker-lau'}
for file in manager.rglob('cgroup.procs'):
    for pid in file.read_text().split():assert Path('/proc',pid,'comm').read_text().strip() in allowed
assert run(['systemctl','show','ssh.service','-p','KillMode','--value'])=='process'
assert run(['dpkg','--audit'])==''
run(['/usr/sbin/sshd','-t'])
services=['systemd-timesyncd.service','systemd-udevd.service','systemd-journald.service',
          'systemd-logind.service','unattended-upgrades.service','utilibre-turn-acme.service',
          'ssh.service','user@0.service','systemd-networkd.service']
assert all(run(['systemctl','is-active',s])=='active' for s in services)
result={'status':'restarting','windowConfirmed':True,'startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'before':before,'addresses':address_before,'bootId':boot,'restarted':[]}
def save():receipt.write_text(json.dumps(result,indent=2)+'\n')
save()
try:
    run(['systemctl','daemon-reexec']);result['managerReexecuted']=True;save()
    for service in services:
        run(['systemctl','restart',service]);assert run(['systemctl','is-active',service])=='active'
        result['restarted'].append(service);save()
    run(['/usr/sbin/sshd','-t'])
    assert addresses()==address_before and fleet()==before
    assert run(['systemctl','is-active','utilibre-edge-firewall.service'])=='active'
    subprocess.run(['python3',str(HERE/'release-host-openssl.py'),'verify'],check=True)
    verified=json.loads((out/'release.json').read_text())
    assert verified['status']=='passed' and verified['oldHostLibraryConsumers']==0
    result.update(status='passed',completedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),
        oldHostLibraryConsumers=0,productionContainersUnchanged=True,networkAddressesUnchanged=True,
        rebootPerformed=False,kernel=os.uname().release)
except BaseException:
    result['status']='needs-inspection';save();raise
save();print('Host services and managers restarted; zero old OpenSSL consumers, unchanged containers and network addresses')
