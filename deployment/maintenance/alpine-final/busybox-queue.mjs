// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// One repair unit per immutable parent, even for an image with many consumers.
// The planner never changes a finding, invokes Docker, downloads or authorizes.
export const profile='20261220';
export const versions={'3.22':'1.37.0-r24','3.23':'1.37.0-r34','3.24':'1.37.0-r35'};
export const packages=['busybox','busybox-binsh','ssl_client'];
const revision=value=>typeof value==='string' && /^1\.37\.0-r[1-9]\d{0,3}$/.test(value)?Number(value.split('-r')[1]):null;
const validId=value=>typeof value==='string'&&/^sha256:[a-f0-9]{64}$/.test(value);
const ordered=list=>[...new Set(list)].sort();
const same=(left,right)=>JSON.stringify(ordered(left))===JSON.stringify(ordered(right));
function classify(image,rows){
 if(!image||!validId(image.id)||image.status!=='checked'||image.os?.family!=='alpine'||image.os?.inventory!=='present'||image.eosl)return 'unverified-image';
 const branch=/^(3\.\d+)\.\d+$/.exec(image.os.name)?.[1];
 if(!Object.hasOwn(versions,branch))return 'unreviewed-branch';
 if(!image.containers?.length||image.containers.some(x=>!/^\w[\w.-]*$/.test(x))||
    rows.some(row=>!Array.isArray(row.containers)||!same(row.containers,image.containers)))return 'consumer-drift';
 const prior=rows[0].installed,version=versions[branch];
 if(!same(rows.map(row=>row.package),packages)||!revision(prior)||revision(prior)>=revision(version)||
    rows.some(row=>row.type!=='alpine'||row.installed!==prior||!revision(row.fixed)||
                   revision(row.fixed)<=revision(prior)||revision(row.fixed)>revision(version)))return 'unsupported-package-set';
 if(rows.some(row=>!['needs-review','confirmed'].includes(row.status)))return 'mixed-review-state';
 const keys=ordered(rows.map(row=>row.key));
 if(keys.length!==rows.length||keys.some(key=>!/^[a-f0-9]{64}$/.test(key)))return 'invalid-record';
 return {image:image.id,names:ordered(image.containers),branch,prior,version,keys,
  candidateTag:'utilibre-busybox:'+profile+'-'+image.id.slice(7,19)};
}
export function busyboxQueue(queue,report){
 const plan={profile,scanDate:queue.scanDate,approval:false,units:[],blocked:[],status:'incomplete'};
 if(queue.status!=='current'||report.status!=='checked'||!report.completedAt||queue.scanDate!==report.completedAt||
    !report.images?.length||report.images.length!==report.expectedImages)return plan;
 const images=new Map(report.images.map(image=>[image.id,image]));
 if(images.size!==report.images.length)return plan;
 const byParent=new Map();
 for(const row of queue.items){
  if(row.scope!=='runtime-image'||!packages.includes(row.package))continue;
  if(!byParent.has(row.artifact))byParent.set(row.artifact,[]);
  byParent.get(row.artifact).push(row);
 }
 for(const id of [...byParent.keys()].sort()){
  const rows=byParent.get(id);
  if(!rows.some(row=>row.type==='alpine'&&['needs-review','confirmed'].includes(row.status)))continue;
  const result=classify(images.get(id),rows);
  if(typeof result==='string')plan.blocked.push({image:validId(id)?id:null,reason:result});
  else plan.units.push(result);
 }
 plan.status='planned';
 return plan;
}
