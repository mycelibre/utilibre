// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import {isDeepStrictEqual as same} from 'node:util';

const text=s=>typeof s==='string'&&s.trim().length>0;
function obligations(changes){
  const expected=new Map();
  for(const entry of changes){
    const {subject,id,meaning,kind}=entry??{};
    if(![subject,id,meaning].every(text)||!['acknowledged','offline'].includes(kind))return null;
    const key=JSON.stringify([subject,id]);
    if(expected.has(key)&&!same(expected.get(key),entry))return null;
    expected.set(key,entry);
  }
  return expected;
}

// Compare independent obligations and committed effects. Repeated observations
// of one effect are harmless. Two distinct commits for one change are not.
export function reconcileChanges(witness, observations) {
  const unknown={status:'unknown',accounted:null};
  if(!witness||!Array.isArray(witness.changes)||!Array.isArray(observations))return unknown;
  const fail={status:'fail',accounted:null};
  if(witness.independent!==true||witness.complete!==true)return unknown;
  const expected=obligations(witness.changes),seen=new Map(),commits=new Map();
  if(!expected)return fail;
  let uncertain=false;
  for(const row of observations){
    const {subject,id,meaning,commit,confirmed}=row??{};
    const key=JSON.stringify([subject,id]);
    if(!expected.has(key)||expected.get(key).meaning!==meaning||
       (row.kind!==undefined&&row.kind!==expected.get(key).kind))return fail;
    if(!text(commit)||confirmed!==true){uncertain=true;continue;}
    if((seen.has(key)&&seen.get(key)!==commit)||(commits.has(commit)&&commits.get(commit)!==key))return fail;
    seen.set(key,commit);
    commits.set(commit,key);
  }
  if(uncertain)return unknown;
  const offline=[...expected.values()].filter(e=>e.kind==='offline').length;
  return {status:seen.size===expected.size?'pass':'fail',accounted:seen.size,
    acknowledged:expected.size-offline,offline,outstanding:expected.size-seen.size};
}

// A worksheet for an isolated rehearsal, never a command to restore or cut over.
// The plan, recovery point and post-cutoff history are independent of the copy.
export function exerciseRecovery(plan, run, now) {
  const result={status:'unknown',completed:[],dataAge:null,usableAfter:null,reconciledAfter:null};
  const stop=status=>({...result,status});
  if(!plan||!run)return result;
  const times=[plan.loss,plan.point,now];
  if(!times.every(n=>Number.isSafeInteger(n)&&n>=0)||!plan.software||!plan.configuration||!plan.set||!plan.identity||!plan.reader||!plan.other||
    plan.reader===plan.other||![plan.saved?.feed,plan.saved?.article,plan.saved?.tag].every(Boolean)||
    !plan.witness?.set||!plan.withdrawn?.length)return result;
  result.dataAge=plan.loss-plan.point;
  if(result.dataAge<0||now<plan.loss)return stop('fail');
  function stage(name, expected){
    let missing=false;
    for(const [key,value] of Object.entries(expected)){
      if(run?.[key]==null)missing=true;
      else if(!same(run[key],value))return 'fail';
    }
    if(missing)return 'unknown';
    result.completed.push(name);
  }
  let issue=stage('isolation',{isolated:true,effectsHeld:true,independentKeys:true,software:plan.software,
    configuration:plan.configuration,backupVerified:true,set:plan.set,clockVerified:true});
  if(issue)return stop(issue);
  if(plan.witness.set!==plan.set||plan.witness.point!==plan.point||plan.witness.through!==plan.loss)
    return stop('fail');
  const {changes,independent,complete}=plan.witness;
  if(independent!==true||complete!==true||!Array.isArray(changes))return result;
  // A clean query is meaningful only if we can show which exclusions
  // were tested. Use opaque fixture IDs and keep them out of the result.
  const exclusions=plan.witness.exclusions;
  for(const kind of ['deleted','expired','revoked']){
    const ids=exclusions?.[kind];
    if(!Array.isArray(ids)||!ids.length)return result;
    if(!ids.every(text)||new Set(ids).size!==ids.length)return stop('fail');
  }
  if(!obligations(changes))return stop('fail');
  const checkpoint=plan.checkpoint;
  if(plan.resuming===true&&checkpoint===undefined)return result;
  if(checkpoint!==undefined){
    if(!text(checkpoint?.target)||!text(run.target)||!Array.isArray(checkpoint.observations))return result;
    if(checkpoint.target!==run.target||checkpoint.set!==plan.set||
       checkpoint.point!==plan.point||checkpoint.through!==plan.loss)return stop('fail');
  }
  // This exercise must actually cover a late acknowledgement on the
  // selected account. A second account can have separate offline work.
  if(changes.some(e=>![plan.reader,plan.other].includes(e?.subject)))return stop('fail');
  if(!changes.some(e=>e.subject===plan.reader&&e.kind==='acknowledged'))return result;
  issue=stage('identity',{identity:plan.identity,exclusionsChecked:exclusions,oldSessionDenied:true,revokedGrants:[],withdrawn:plan.withdrawn,
    deletedVisible:[],expiredVisible:[],writersClosed:true,messagesSent:0});
  if(issue)return stop(issue);
  // A mixed newsletter store remains withheld pending its own review.
  issue=stage('temporary storage',{privateBinStore:'temporary',pastes:[],newsletter:'held'});
  if(issue)return stop(issue);
  issue=stage('export',{reader:plan.reader,exported:plan.saved,other:plan.other,otherPopulated:true,
    otherDenied:true,badControlRejected:true});
  if(issue)return stop(issue);
  if(!Number.isSafeInteger(run.usableAt))return result;
  if(run.usableAt<plan.loss||run.usableAt>now)return stop('fail');
  result.usableAfter=run.usableAt-plan.loss;
  result.changes=reconcileChanges(plan.witness,run.observations);
  if(result.changes.status!=='pass')return stop(result.changes.status);
  if(checkpoint){
    // Re-read the complete effects first. Prior observations must agree but
    // must never supply an effect missing from the recovered application.
    const all=reconcileChanges(plan.witness,[...checkpoint.observations,...run.observations]);
    if(all.status!=='pass'){result.changes=all;return stop(all.status);}
  }
  if(run.finished!==true||!Number.isSafeInteger(run.reconciledAt)){
    if(run.finished===false&&Number.isSafeInteger(plan.maxElapsed)&&now-plan.loss>plan.maxElapsed)return stop('fail');
    return result;
  }
  if(run.reconciledAt<run.usableAt||run.reconciledAt>now)return stop('fail');
  result.reconciledAfter=run.reconciledAt-plan.loss;
  result.completed.push('history');
  issue=stage('disposal',{cleanup:true});
  if(issue)return stop(issue);
  if(![plan.maxAge,plan.maxElapsed].every(n=>Number.isSafeInteger(n)&&n>=0))return result;
  return stop(result.dataAge>plan.maxAge||result.reconciledAfter>plan.maxElapsed?'fail':'pass');
}
