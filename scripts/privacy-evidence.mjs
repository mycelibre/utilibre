// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Evaluate a scoped, independently specified exercise. No network or log output.
import {isDeepStrictEqual as same} from 'node:util';

function verdict() {
  let result='pass';
  return {
    check(value, expected=true) {
      if(value==null) {
        if(result==='pass')result='unknown';
      } else if(!same(value,expected))result='fail';
    },
    status:()=>result
  };
}

// A single operation includes its own setup, decision and result. For example,
// signalling during setup does not permit file contents on that socket.
export function checkOperation(policy, trace) {
  const browser=verdict();
  for(const key of ['service','mode','language','entry','destination','outcome']){
    if(!policy[key])throw Error('Missing operation scope');
    browser.check(trace?.[key],policy[key]);
  }
  const scope=browser.status();
  for(const control of ['network','storage','socket','worker']){
    browser.check(trace?.controls?.[control]===true?true:null);
  }
  if(!['action','cancel','error'].includes(policy.outcome))throw Error('Invalid operation');
  const stages=['discovery','setup','draft',policy.outcome];
  browser.check(Array.isArray(trace?.steps)?trace.steps.map(step=>step?.phase):null,stages);
  for(const [index,phase] of stages.entries()){
    const step=trace?.steps?.[index];
    browser.check(step?.complete===true?true:null);
    browser.check(step?.authorized);
    // Socket and worker effects normally use the network/storage lists.
    // A separate observation cannot bypass either list.
    for(const channel of ['socket','worker']){
      if(step && Object.hasOwn(step,channel))browser.check(step[channel],[]);
    }
    for(const channel of ['network','storage']){
      const allowed=policy[phase]?.[channel];
      if(!Array.isArray(allowed))throw Error('Missing channel policy');
      browser.check(step?.[channel],allowed);
    }
  }
  const boundary=layer=>{
    const v=verdict();
    if(policy[layer]===undefined){
      if(trace?.[layer]==null)return 'outside-scope';
      return same(trace[layer],[])?'outside-scope':'fail';
    }
    if(scope!=='pass')return scope;
    v.check(trace?.[layer],policy[layer]);
    return v.status();
  };
  return {browser:browser.status(),backend:boundary('backend'),provider:boundary('provider'),edge:boundary('edge')};
}

// Only return bounded outcomes. Raw markers and account identifiers stay
// within the caller's isolated fixture.
export function checkControls(plan, seen, now) {
  const v=verdict();
  const names=ids=>Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&
    ids.every(id=>typeof id==='string'&&id.trim());
  if(!plan.identity||!names(plan.own)||!names(plan.other)||plan.own.some(id=>plan.other.includes(id))||
    !names(plan.layers)||!names([plan.benign,plan.privateMarker])||!names(plan.roles?.issuer)||
    !plan.scanner||!plan.lifecycle||!Array.isArray(plan.findings))throw Error('Invalid controls');
  // A mistaken grant in the expected inventory must not legitimize itself.
  for(const role of ['portal','maintenance','backup','worker','relay']){
    const grants=plan.roles[role];
    if(!Array.isArray(grants)||grants.some(grant=>plan.roles.issuer.includes(grant)))
      throw Error('Invalid controls');
  }
  v.check(seen?.identity,plan.identity);
  v.check(seen?.visible,plan.own);
  v.check(seen?.otherVisible,plan.other);
  v.check(seen?.foreign,[]);
  v.check(seen?.revoked);
  v.check(seen?.cleanup);
  v.check(seen?.roles,plan.roles);
  const checks={};
  for(const layer of plan.layers){
    const sample=seen?.logs?.[layer];
    if(typeof sample!=='string'){v.check(null);continue;}
    const redacted=!sample.includes(plan.privateMarker),benign=sample.includes(plan.benign);
    checks[layer]={redacted,benign};
    v.check(redacted);
    v.check(benign);
  }
  v.check(seen?.scanner,plan.scanner);
  v.check(seen?.packages==null?null:Number.isSafeInteger(seen.packages)&&seen.packages>0);
  v.check(seen?.lifecycle,plan.lifecycle);
  v.check(seen?.findings==null?null:Array.isArray(seen.findings)&&
    seen.findings.every(f=>plan.findings.some(approved=>same(f,approved)))&&
    seen.findings.every((f,i)=>!seen.findings.slice(0,i).some(other=>same(f,other))));
  const {reviewed,expires}=plan;
  v.check([now,reviewed,expires].every(Number.isSafeInteger)&&reviewed<=now&&now<expires&&
    expires-reviewed<=31*86400000);
  return {status:v.status(),checks};
}
