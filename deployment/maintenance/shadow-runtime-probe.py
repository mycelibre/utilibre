import concurrent.futures
import errno
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess as sp
import sys

QUERY=r'''
dpkg-query -W -f='pkg	${Package}	${Version}	${source:Package}	${db:Status-Status}\n' passwd login.defs login util-linux uidmap libsubid4 logrotate openssh-server 2>/dev/null || true
for name in su login runuser passwd useradd usermod newuidmap newgidmap sshd telnetd in.telnetd rlogind in.rlogind lastb; do
    for dir in /usr/local/sbin /usr/local/bin /usr/sbin /usr/bin /sbin /bin; do
        file=$dir/$name
        test -f "$file" && test -x "$file" || continue
        path=$(readlink -f "$file"); test -n "$path" || exit 78
        owner=$(dpkg-query -S "$path" 2>/dev/null | sed -n '1s/: .*//p')
        if test -z "$owner"; then owner=$(dpkg-query -S "$file" 2>/dev/null | sed -n '1s/: .*//p'); fi
        if test -z "$owner"; then
            case "$path" in
                /usr/bin/*|/usr/sbin/*) owner=$(dpkg-query -S "${path#/usr}" 2>/dev/null | sed -n '1s/: .*//p');;
            esac
        fi
        printf 'exec\t%s\t%s\t%s\t%s\t%s\n' "$name" "$path" "$owner" "$(stat -Lc '%a' "$path")" "$(sha256sum "$path" | cut -d' ' -f1)"
        break
    done
done
if test -r /etc/login.defs; then
    printf 'config\tlogin.defs\t%s\n' "$(sha256sum /etc/login.defs | cut -d' ' -f1)"
    awk '$1~/^(LOG_UNKFAIL_ENAB|SUB_UID_MIN|SUB_UID_MAX|SUB_UID_COUNT|SUB_GID_MIN|SUB_GID_MAX|SUB_GID_COUNT)$/ && NF>=2 {printf "setting\t%s\t%s\n",$1,$2}' /etc/login.defs
fi
if test -r /etc/nsswitch.conf; then
    awk '$1~/^(passwd|group|subid):$/ {sub(/#.*/,""); printf "nss\t%s\t%s\n",$1,substr($0,index($0,":")+1)}' /etc/nsswitch.conf
fi
for group in uid gid; do
    path=/etc/sub$group
    if test -f "$path"; then
        printf 'config\tsub%s\t%s\n' "$group" "$(sha256sum "$path" | cut -d' ' -f1)"
        awk -F: 'NF==3 && $2~/^[0-9]+$/ && $3~/^[0-9]+$/ {print "range\t'"$group"'\t" $2 "\t" $3; next} NF {print "invalidrange\t'"$group"'"}' "$path"
    fi
    db=/etc/passwd; [ "$group" = uid ] || db=/etc/group
    if [ -r "$db" ]; then
        awk -F: '$3~/^[0-9]+$/ {print "account\t'"$group"'\t" $3; if ("'"$group"'"=="uid" && $3!=0 && $4~/^[0-9]+$/) print "primary\t" $4; if ("'"$group"'"=="gid" && $4!="") print "members\t" $3}' "$db"
    fi
done
if test -r /proc/sys/dev/tty/legacy_tiocsti; then printf 'tty\t%s\n' "$(cat /proc/sys/dev/tty/legacy_tiocsti)"; fi
'''
def call(args, timeout=16):
    return sp.check_output(args,timeout=timeout,stderr=sp.PIPE,text=True)

def get_container(role):
    return json.loads(call(['docker','inspect','--type=container',role]))[0]

def probe(role):
    m=get_container(role) if role!='host' else None
    if m and not m['State']['Running']:
        raise ValueError(f'{role} is not running')
    prefix=['docker','exec','--user','0',role] if m else []
    fs=Path('/proc')/str(m['State']['Pid'])/'root' if m else Path('/')
    answer={'image':m and m['Image'],'containerId':m and m['Id'],'pin':m and m['Config']['Image'],
            'packages':{},'executables':{},'configHashes':{},'settings':{},'nss':{},'subids':{},'btmp':{}}
    ids={'uid':set(),'gid':set()};primary=set();members=set();ranges={'uid':[],'gid':[]};invalid=set()
    for line in call([*prefix,'sh','-ec',QUERY]).splitlines():
        kind,*fields=line.split('\t')
        if kind=='pkg':
            pkg,ver,src,status=fields
            if status=='installed':answer['packages'][pkg]=[ver,src]
        elif kind=='exec':
            name,path,owner,mode,digest=fields
            answer['executables'][name]={'path':path,'owner':owner,'mode':mode,'sha256':digest}
        elif kind=='config':
            name,digest=fields;answer['configHashes'][name]=digest
        elif kind=='setting':
            name,val=fields;answer['settings'].setdefault(name,[]).append(val)
        elif kind=='nss':
            ns,val=fields;answer['nss'][ns.strip(':')]=val.strip()
        elif kind=='range':
            typ,first,count=fields
            ranges[typ].append((int(first),int(first)+int(count)))
        elif kind=='invalidrange':
            invalid.add(fields[0])
        elif kind=='account':
            typ,value=fields;ids[typ].add(int(value))
        elif kind=='primary':
            primary.add(int(fields[0]))
        elif kind=='members':
            members.add(int(fields[0]))
        elif kind=='tty':
            answer['legacyTiocsti']=fields[0]
    for typ,intervals in ranges.items():
        limit=sum(any(a<=v<b for a,b in intervals) for v in ids[typ])
        bad=typ in invalid or any(not(0<=a<b<=2**32-1) for a,b in intervals)
        answer['subids'][typ]={'count':len(intervals),'localOverlaps':limit,'malformed':bad}
    for path in sorted((fs/'var/log').glob('btmp*')):
        if not (path.name=='btmp' or path.name.startswith('btmp.') or path.name.startswith('btmp-')):
            continue
        info=path.lstat()
        try:
            acl=bool(os.getxattr(path,'system.posix_acl_access',follow_symlinks=False))
        except OSError as exc:
            if exc.errno not in (errno.ENODATA,errno.ENOTSUP,errno.EOPNOTSUPP):
                raise
            acl=False
        answer['btmp'][path.name]={'regular':stat.S_ISREG(info.st_mode),'uid':info.st_uid,'gid':info.st_gid,
            'mode':format(stat.S_IMODE(info.st_mode),'04o'),'bytes':info.st_size,'hardlinks':info.st_nlink,
            'extendedAcl':acl,'localGroupAccount':info.st_gid in members or info.st_gid in primary}
    for setting in ('/etc/logrotate.d/btmp','/usr/lib/tmpfiles.d/var.conf','/etc/tmpfiles.d/var.conf'):
        path=fs/setting.removeprefix('/')
        if path.is_file():
            content=path.read_text()
            lines=[line.strip() for line in content.splitlines()
                   if not line.lstrip().startswith('#') and (('btmp' in line) or (setting.endswith('/btmp') and line.strip().startswith(('create','su '))))]
            if lines:answer.setdefault('btmpPolicy',{})[setting]={'sha256':hashlib.sha256(content.encode()).hexdigest(),'lines':lines}
    if m:
        cfg=m['HostConfig']
        answer['runtime']={'readOnly':cfg['ReadonlyRootfs'],'privileged':cfg['Privileged'],
            'user':m['Config']['User'],'securityOpt':cfg['SecurityOpt'],'capAdd':cfg['CapAdd'],
            'pathMounts':[x['Destination'] for x in m['Mounts'] if x['Destination'] in ('/','/etc','/usr','/usr/bin','/var','/var/log','/var/log/btmp','/etc/login.defs','/etc/subuid','/etc/subgid')]}
        latest=get_container(role)
        if (latest['Id'],latest['State']['Pid'],latest['State']['Running'])!=(m['Id'],m['State']['Pid'],True):
            raise ValueError(f'{role} changed during the probe')
    return answer

def guard(state, kind, package, version):
    """Return only the facts needed for one package and advisory."""
    installed = state['packages'].get(package)
    if not installed or installed[0] != version or installed[1] != 'shadow':
        return None
    executables = state['executables']
    runtime = state.get('runtime', {})
    nss = state['nss']
    if kind == 'restricted-btmp':
        if state['settings'].get('LOG_UNKFAIL_ENAB') != ['no']:
            return None
        log_files = {}
        for name, record in state['btmp'].items():
            if (not record['regular'] or record['uid'] != 0 or record['hardlinks'] != 1
                    or record['extendedAcl'] or int(record['mode'], 8) & 0o007):
                return None
            if int(record['mode'], 8) & 0o070 and (
                    record['localGroupAccount'] or nss.get('group') != 'files'):
                return None
            log_files[name] = {k:v for k,v in record.items() if k != 'bytes'}
        writers = {name:executables[name] for name in ('login','sshd','telnetd','in.telnetd','rlogind','in.rlogind')
                   if name in executables}
        if 'btmp' not in log_files and writers:
            return None
        return {'config':state['configHashes']['login.defs'], 'restrictedLogFiles':log_files,
                'creationPolicy':state.get('btmpPolicy',{}), 'writers':writers,
                'groupNss':nss.get('group')}
    if kind == 'su-provider-split':
        su = executables.get('su')
        if su is None:
            return {'provider':None}
        provider = state['packages'].get('util-linux')
        if su['owner'] != 'util-linux' or not provider or provider[1] != 'util-linux':
            return None
        return {'provider':su,'providerPackage':provider}
    if kind == 'subordinate-id-boundary':
        if 'newuidmap' in executables or 'newgidmap' in executables or 'uidmap' in state['packages']:
            return None
        if runtime.get('privileged') or 'CAP_SYS_ADMIN' in (runtime.get('capAdd') or []) or 'SYS_ADMIN' in (runtime.get('capAdd') or []):
            return None
        if any(path in ('/','/etc','/usr','/usr/bin','/etc/subuid','/etc/subgid') for path in runtime.get('pathMounts', [])):
            return None
        if any(v['malformed'] or v['localOverlaps'] for v in state['subids'].values()):
            return None
        if nss.get('subid') not in (None,'files'):
            return None
        if any(nss.get(k) != 'files' for k in ('passwd','group')) and any(v['count'] for v in state['subids'].values()):
            return None
        if not runtime and state.get('networkFilesystems'):
            return None
        return {'subids':state['subids'], 'nss':nss, 'providerPackage':None,
                'config':{k:v for k,v in state['configHashes'].items() if k.startswith('sub') or k=='login.defs'},
                'networkFilesystems':state.get('networkFilesystems',[])}
    if kind == 'uidmap-provider-split':
        if 'newuidmap' in executables or 'newgidmap' in executables or 'uidmap' in state['packages']:
            return None
        return {'providerPackage':None}
    raise ValueError(f'Unsupported shadow condition {kind}')

RULES = {
    'CVE-2007-5686':'restricted-btmp',
    'TEMP-0628843-DBAD28':'su-provider-split',
    'CVE-2024-56433':'subordinate-id-boundary',
    'CVE-2026-135901':'uidmap-provider-split',
}
PACKAGES = {'passwd','login.defs','login','libsubid4'}

def fingerprint(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()

def observation(role):
    result = probe(role)
    if role == 'host':
        fs_types = call(['findmnt','-rn','-o','FSTYPE']).splitlines()
        result['networkFilesystems'] = sorted({t for t in fs_types if
            t.startswith(('nfs','cifs','smb','ceph','fuse.sshfs','gluster','9p'))})
    return result

def observations(names):
    def collect(role):
        try:
            return role, observation(role)
        except (ValueError, KeyError, OSError, sp.SubprocessError):
            return role, None
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        return dict(pool.map(collect,names))

def recheck(manifest, queue_rows):
    queue = {row['key']:row for row in queue_rows}
    roles = sorted({n for row in manifest['bindings'] for n in row['roles']})
    states = observations(roles)
    verified = []
    for row in manifest['bindings']:
        current = queue.get(row['key'])
        containers = row['roles']
        if not current or current['status']=='not-rechecked':
            continue
        if any(current[k] != row[k] for k in ('key','id','package','installed','artifact','type','scope')):
            continue
        if set(current['containers'] or ['host']) != set(containers):
            continue
        captures = []
        for role in sorted(containers):
            seen = states.get(role)
            if not seen or (seen['image'] or 'host-dpkg') != row['artifact']:
                break
            state = guard(seen, RULES[row['id']], row['package'], row['installed'])
            if state is None:
                break
            captures.append([role,state])
        if len(captures)==len(containers) and fingerprint(captures)==row['runtimeSha256']:
            verified.append(row['key'])
    return verified

if __name__=='__main__':
    data = json.load(sys.stdin)
    if 'manifest' in data:
        print(json.dumps(recheck(data['manifest'],data['queueRows'])))
    else:
        print(json.dumps(observations(data['roles'])))
