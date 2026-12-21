// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Recheck only an existing, time-limited review. The verified image rejects
// SRV at startup. Bind its exact container and internal network so a recreate
// cannot silently inherit the operator's previous assessment.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';

const service='utilibre-gathio-gathio-1',backend='utilibre-gathio_backend';
function inspect(type,name,format){
 return execFileSync('docker',['--host','unix:///var/run/docker.sock',type,'inspect','--format',format,name],
  {encoding:'utf8',timeout:5000,maxBuffer:16384,stdio:['ignore','pipe','pipe']}).trim();
}
export function directBinding(read=inspect){
 // No Config.Env, command arguments, mount sources or user content.
 const format=['.Id','.Image','.State.Running','.HostConfig.ReadonlyRootfs','.HostConfig.Privileged',
  '.Config.WorkingDir','.Config.User','.HostConfig.NetworkMode'].map(field=>'{{'+field+'}}').join('\n')+
  '\n{{range .NetworkSettings.Networks}}{{.NetworkID}} {{end}}';
 const info=read('container',service,format);
 const [id,image,...values]=info.split('\n');
 const network=read('network',backend,'{{.Id}} {{.Internal}}');
 const [net]=network.split(' ');
 if(!/^[a-f0-9]{64}$/.test(id)||!/^sha256:[a-f0-9]{64}$/.test(image)||!/^[a-f0-9]{64}$/.test(net)||
    network!==net+' true'||!isDeepStrictEqual(values,['true','true','false','/srv/gathio','1000:1000',backend,net]))
  throw Error('Gathio runtime conditions changed');
 return {image,sha256:createHash('sha256').update(info+'\n'+network).digest('hex')};
}
export function verifyDirectReview(digest,items,read=inspect){
 const binding=directBinding(read);
 if(binding.sha256!==digest)return [];
 const rows=items.filter(row=>row.scope==='runtime-image'&&row.artifact===binding.image&&
  row.package==='mongodb'&&row.installed==='4.17.2'&&row.id==='CVE-2026-126837'&&
  row.status!=='not-rechecked'&&isDeepStrictEqual(row.containers,[service]));
 return rows.length===1?[rows[0].key]:[];
}
