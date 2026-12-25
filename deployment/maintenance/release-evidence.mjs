// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Compare separately approved identities and private run evidence. This summary
// cannot change the queue, a decision, a release or a review deadline.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const image=value=>typeof value==='string'&&value.startsWith('sha256:')&&digest(value.slice(7));
const unique=values=>new Set(values).size===values.length;
const hour=3600000;
const validTime=(time,now)=>Number.isFinite(Date.parse(time))&&new Date(time).toISOString()===time&&Date.parse(time)<=now;
export function binding(target){
  const {id,commit,inputs,patches,source,candidate,rollback,scopes}=target;
  if(!/^[a-z0-9][a-z0-9-]*$/.test(id)||!/^[a-f0-9]{40}$/.test(commit)||
    ![inputs,patches,source].every(digest)||!image(candidate)||!image(rollback)||candidate===rollback||
    !Array.isArray(scopes)||!scopes.includes('task')||!unique(scopes)||
    scopes.some(s=>!['task','sign-in','restore','edge','upgrade','rollback','kuma-runtime'].includes(s)))
    throw Error('Incomplete release identity');
  return createHash('sha256').update(JSON.stringify([id,commit,inputs,patches,source,candidate,rollback,[...scopes].sort()])).digest('hex');
}
export function assess(target,receipts,now){
  const key=binding(target);
  const proof=stage=>{
    const candidates=receipts.filter(r=>r.id===target.id&&r.stage===stage);
    if(candidates.length!==1)return null;
    const r=candidates[0];
    if(r.binding!==key||r.image!==target.candidate||r.status!=='passed'||!digest(r.report)||
      !validTime(r.at,now)||!validTime(r.expires,Infinity)||Date.parse(r.expires)<=now)return null;
    return r;
  };
  const result={id:target.id,stage:'proposed',pending:[]};
  const built=proof('built');
  if(!built)return {...result,pending:['built']};
  result.stage='built';
  const after=(r,t)=>!!r&&Date.parse(r.at)>=Date.parse(t.at);
  const scopes=target.scopes.filter(s=>s!=='edge');
  for(const scope of scopes)if(!after(proof(scope),built))result.pending.push(scope);
  if(result.pending.length)return result;
  result.stage='rehearsed';
  const released=proof('released');
  if(!released||released.running!==target.candidate||!scopes.every(s=>after(released,proof(s))))
    return {...result,pending:['released']};
  result.stage='released';
  if(target.scopes.includes('edge')&&!after(proof('edge'),released))result.pending.push('edge');
  const scan=proof('scan');
  if(!after(scan,released)||scan.running!==target.candidate||!digest(scan.database)||
    !validTime(scan.databaseAt,Date.parse(scan.at))||now-Date.parse(scan.databaseAt)>36*hour||
    scan.coverage!=='complete'||scan.inventory!==target.inputs)result.pending.push('scan');
  else result.stage='rescanned';
  return result;
}
export function releaseSummary(approved,observations,now=Date.now()){
  const pending='Release inventory or evidence unavailable. Artifact verification pending.';
  try {
    if(!Array.isArray(approved)||!approved.length||!unique(approved.map(t=>t.id))||
      !Array.isArray(observations)||observations.some(r=>!approved.some(t=>t.id===r.id)))return pending;
    const results=approved.map(t=>assess(t,observations,now));
    const count=k=>results.filter(r=>r.stage===k).length;
    return 'Release evidence — '+['proposed','built','rehearsed','released','rescanned']
      .map(k=>k+' '+count(k)).join(', ')+'. Pending checks on '+results.filter(r=>r.pending.length).length+' targets. '+
      'edge pending '+results.filter((r,i)=>approved[i].scopes.includes('edge')&&
        (!['released','rescanned'].includes(r.stage)||r.pending.includes('edge'))).length+
      ', scan pending '+results.filter(r=>r.stage!=='rescanned').length+'.';
  }catch{return pending;}
}
