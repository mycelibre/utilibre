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
const list=ids=>Array.isArray(ids)&&ids.length>0&&unique(ids)&&ids.every(id=>typeof id==='string'&&id.trim());
const same=(expected,seen)=>list(expected)&&list(seen)&&isDeepStrictEqual(expected.toSorted(),seen.toSorted());
function reviewPlan(target){
  const r=target.review;
  const manifest=m=>m && typeof m==='object' && !Array.isArray(m) && Object.values(m).every(digest);
  if(!r||!list(r.tests)||!list(r.probes)||!list([r.attempt])||!list([r.schema])||
     ![r.tools,r.configuration,r.withdrawals,r.privacy,r.admissions].every(digest)||
     !manifest(r.dependencies)||!Object.keys(r.dependencies).length||!manifest(r.assets)||
     (target.id==='portal'&&(!target.scopes.includes('edge')||![r.assets.en,r.assets.es].every(digest))))throw Error('Incomplete review plan');
  if(target.id==='portal'){
    for(const [kind,ids] of [['test',r.tests],['probe',r.probes]]){
      const pair=['en','es'].map(lang=>r.languages?.[lang]?.[kind]);
      if(!list(pair)||!pair.every(id=>ids.includes(id)))throw Error('Missing bilingual review cases');
    }
  }
  return r;
}
export function binding(target){
  const {id,commit,inputs,patches,source,candidate,rollback,scopes}=target;
  if(!/^[a-z0-9][a-z0-9-]*$/.test(id)||!/^[a-f0-9]{40}$/.test(commit)||
    ![inputs,patches,source].every(digest)||!image(candidate)||!image(rollback)||candidate===rollback||
    !Array.isArray(scopes)||!scopes.includes('task')||!unique(scopes)||
    scopes.some(s=>!['task','sign-in','restore','edge','upgrade','rollback','kuma-runtime'].includes(s)))
    throw Error('Incomplete release identity');
  const identity=[id,commit,inputs,patches,source,candidate,rollback,[...scopes].sort()];
  if(target.review!==undefined)identity.push(reviewPlan(target));
  return createHash('sha256').update(JSON.stringify(identity)).digest('hex');
}
export function assess(target,receipts,now){
  const key=binding(target);
  const proof=stage=>{
    const candidates=receipts.filter(r=>r.id===target.id&&r.stage===stage);
    if(candidates.length!==1)return null;
    const r=candidates[0];
    if(r.binding!==key||r.image!==target.candidate||r.status!=='passed'||!digest(r.report)||
      !validTime(r.at,now)||!validTime(r.expires,Infinity)||Date.parse(r.expires)<=now)return null;
    // An unreviewed receipt can still contradict its own identity list.
    if((stage==='task'&&r.tests!==undefined&&!list(r.tests))||
       (stage==='edge'&&r.probes!==undefined&&!list(r.probes)))return null;
    if(target.review&&((stage==='task'&&!same(target.review.tests,r.tests))||
        (stage==='edge'&&!same(target.review.probes,r.probes))))return null;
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
    const historical=approved.filter(t=>!t.review).length;
    const count=k=>results.filter(r=>r.stage===k).length;
    return 'Release evidence — '+['proposed','built','rehearsed','released','rescanned']
      .map(k=>k+' '+count(k)).join(', ')+'. Pending checks on '+results.filter((r,i)=>r.pending.length||!approved[i].review).length+' targets. '+
      'edge pending '+results.filter((r,i)=>approved[i].scopes.includes('edge')&&
        (!['released','rescanned'].includes(r.stage)||r.pending.includes('edge'))).length+
      ', scan pending '+results.filter(r=>r.stage!=='rescanned').length+'.'+
      (historical?' Historical targets without a reviewed test and probe list — '+historical+'.':'');
  }catch{return pending;}
}

// A stage in the digest is historical. Check the actual observations at
// each boundary against a separately reviewed plan, never the previous run.
export function checkApproval(target, approval, now) {
  const r=reviewPlan(target), key=binding(target);
  if(!approval)return 'unknown';
  if(approval.binding!==key || approval.attempt!==r.attempt || approval.status!=='approved' ||
    !validTime(approval.at,now)||!validTime(approval.expires,Infinity)||Date.parse(approval.expires)<=now)
    return 'fail';
  return 'pass';
}

export function checkRelease(target, approval, seen, now) {
  const decision=checkApproval(target,approval,now);
  if(decision!=='pass')return decision;
  if(!seen)return 'unknown';
  const r=target.review;
  const expected={binding:approval.binding,candidate:target.candidate,previous:target.rollback,source:target.source,
    sourceAvailable:true,isolated:true};
  for(const k of ['attempt','configuration','tools','dependencies','schema','privacy','admissions','withdrawals','assets'])
    expected[k]=r[k];
  let missing=false;
  for(const [k,value] of Object.entries(expected)){
    if(seen[k]==null)missing=true;
    else if(!isDeepStrictEqual(seen[k],value))return 'fail';
  }
  for(const k of ['probes','tests']){
    if(seen[k]==null)missing=true;
    else if(!same(r[k],seen[k]))return 'fail';
  }
  return missing?'unknown':'pass';
}

// The caller observes the selected image, isolated task and both locales.
// A list of intended tests alone is insufficient. Edge and rescan receipts
// belong to the separate post-release assessment.
export function portalStepMatches(target,seen,phase,active,started,now) {
  const r=target.review;
  if(target.id!=='portal'||seen.phase!==phase||![started,seen.observedAt,now].every(Number.isSafeInteger)||
     seen.observedAt<started||seen.observedAt>now||
     seen.running!==(active?target.candidate:target.rollback))return false;
  const prior={image:target.rollback,privacy:r.privacy,admissions:r.admissions,withdrawals:r.withdrawals};
  if(!isDeepStrictEqual(seen.prior,prior)||!Array.isArray(seen.pages)||seen.pages.length!==2)return false;
  for(const lang of ['en','es']){
    const page=seen.pages.find(p=>p?.lang===lang);
    if(page?.passed!==true||page.test!==r.languages[lang].test||page.asset!==r.assets[lang])return false;
  }
  const stages=['built',...target.scopes.filter(scope=>scope!=='edge')];
  if(!Array.isArray(seen.receipts)||seen.receipts.some(row=>row?.id!==target.id)||
     !same(stages,seen.receipts.map(row=>row.stage)))return false;
  return assess(target,seen.receipts,now).stage==='rehearsed';
}

// Never infer a reversible data transition from an image pin. These are
// constraints on a proposed path, not permission to perform a rollback.
export function recoveryOptions(history) {
  const closed={image:false,snapshot:false};
  if(!Array.isArray(history)||!history.length||history.some(h=>!h||h.policyPreserved!==true||
      h.retirement!=='complete'||h.effects!=='held'||h.writes!==false||typeof h.activated!=='boolean'))return closed;
  const end=history.at(-1);
  return {image:history.every(h=>h.compatible===true),
    snapshot:history.every(h=>!h.activated)&&end.drained===true&&digest(end.backup)&&history.every(h=>h.rehearsed===end.backup)};
}
