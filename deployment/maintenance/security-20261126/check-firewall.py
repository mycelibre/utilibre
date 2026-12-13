"""Exercise the real ingress helper with DNAT in disposable network namespaces."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

HERE=Path(__file__).resolve().parent
REPO=HERE.parents[2]
ROOT=Path('/var/lib/utilibre-maintenance/security-20261126/firewall')
assert os.readlink('/proc/self/ns/net') != os.readlink('/proc/1/ns/net'), 'Run under unshare --net'
helper=REPO/'deployment/utilibre/scripts/utilibre-edge-firewall'
ports_file=REPO/'deployment/utilibre/extra-http-origin-ports'
ports=[int(p) for p in json.loads((ROOT/'public-origins.json').read_text())]
run=lambda a,**k:subprocess.run(a,check=True,capture_output=True,timeout=15,**k)
children=[]
def child():
    p=subprocess.Popen(['unshare','--net','sleep','120'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    children.append(p)
    for _ in range(40):
        if os.readlink('/proc/'+str(p.pid)+'/ns/net') != os.readlink('/proc/self/ns/net'):return p.pid
        time.sleep(.05)
    raise RuntimeError('fixture namespace readiness')
def ns(pid,*args):return run(['nsenter','-t',str(pid),'-n',*args])
try:
    client,server=child(),child()
    run(['ip','link','set','lo','up'])
    for router,peer,pid,local,remote in [('eth0','client',client,'10.10.1.43/24','10.10.1.3/24'),
                                      ('backend','server',server,'172.31.1.1/24','172.31.1.2/24')]:
        run(['ip','link','add',router,'type','veth','peer','name',peer])
        run(['ip','link','set',peer,'netns',str(pid)])
        run(['ip','addr','add',local,'dev',router]);run(['ip','link','set',router,'up'])
        ns(pid,'ip','link','set','lo','up');ns(pid,'ip','addr','add',remote,'dev',peer);ns(pid,'ip','link','set',peer,'up')
    ns(client,'ip','addr','add','10.10.1.4/24','dev','client')
    ns(server,'ip','route','add','default','via','172.31.1.1')
    run(['sysctl','-w','net.ipv4.ip_forward=1'])
    run(['iptables','-N','DOCKER-USER']);run(['iptables','-A','FORWARD','-j','DOCKER-USER'])
    for port in [*ports,2526,2527,18081]:
        run(['iptables','-t','nat','-A','PREROUTING','-d','10.10.1.43','-p','tcp','--dport',str(port),
             '-j','DNAT','--to-destination','172.31.1.2:8080'])
    code='import socket\ns=socket.socket();s.bind(("172.31.1.2",8080));s.listen()\nwhile True:\n c,a=s.accept();c.recv(8192);c.sendall(b"HTTP/1.0 200 OK\\r\\nContent-Length: 7\\r\\n\\r\\nfixture");c.close()'
    server_log=(ROOT/'fixture-server.log').open('wb')
    web=subprocess.Popen(['nsenter','-t',str(server),'-n','python3','-c',code],stdout=server_log,stderr=server_log)
    children.append(web)
    def probe(port,source):
        p=subprocess.run(['nsenter','-t',str(client),'-n','curl','--noproxy','*','--interface',source,
                          '--connect-timeout','0.3','--max-time','1','-fsS','http://10.10.1.43:'+str(port)+'/'],
                         capture_output=True,timeout=3)
        (ROOT/'last-fixture-probe.json').write_text(json.dumps({'port':port,'source':source,'exit':p.returncode,
            'stdout':p.stdout.decode(errors='replace'),'stderr':p.stderr.decode(errors='replace')})+'\n')
        return p.returncode==0 and p.stdout==b'fixture'
    for _ in range(20):
        if probe(4173,'10.10.1.3'):break
        time.sleep(.05)
    else:raise RuntimeError('HTTP fixture readiness')
    with tempfile.TemporaryDirectory(prefix='utilibre-firewall-fixture-') as tmp:
        env_file=Path(tmp)/'settings';env_file.write_text('PRIVATE_BIND_IP=10.10.1.43\nEDGE_PROXY_IP=10.10.1.3\nPORTAL_PORT=4173\nSEARXNG_PORT=8888\nREDLIB_PORT=3002\nFRESHRSS_PORT=3106\nPRIVATEBIN_PORT=3108\n');env_file.chmod(0o600)
        env={**os.environ,'UTILIBRE_EDGE_FIREWALL_ENV_FILE':str(env_file),'UTILIBRE_EDGE_FIREWALL_PORTS_FILE':str(ports_file)}
        run(['sh',str(helper),'validate'],env=env)
        run(['sh',str(helper),'apply'],env=env)
        rules=run(['iptables-save','-t','filter']).stdout
        # iptables-save timestamps are excluded from the idempotence comparison.
        normalize=lambda data:b'\n'.join(l for l in data.splitlines() if not l.startswith(b'#'))
        run(['sh',str(helper),'apply'],env=env)
        assert normalize(rules)==normalize(run(['iptables-save','-t','filter']).stdout)
        for port in ports:
            assert probe(port,'10.10.1.3'),('edge denied',port)
            assert not probe(port,'10.10.1.4'),('unauthorized accepted',port)
        for port in (2526,2527,18081):
            assert probe(port,'10.10.1.3') and probe(port,'10.10.1.4'),('unrelated port changed',port)
        run(['sh',str(helper),'remove'],env=env)
        assert all(probe(p,'10.10.1.4') for p in ports)
    (ROOT/'isolated-check.json').write_text(json.dumps({'passed':True,'ports':ports,
        'helperSha256':hashlib.sha256(helper.read_bytes()).hexdigest(),
        'allowedExactEdge':True,'otherSourceDropped':True,'mailAndUnselectedPortsUnchanged':True,
        'idempotent':True,'scopedRollbackPassed':True,'productionNetworkChanged':False},indent=2)+'\n')
    print('17 HTTP ports: exact edge accepted, other source dropped; mail/unselected ports and rollback pass')
finally:
    for p in reversed(children):
        p.terminate()
        try:p.wait(timeout=3)
        except subprocess.TimeoutExpired:p.kill();p.wait()
