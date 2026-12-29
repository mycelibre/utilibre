// Pure freshness/result checks reused by alerts and tests. No visitor metadata.
// The running Node process can keep serving after its bind-mounted modules
// disappear. Check the two entry points loaded by server.js before a restart.
export function cryptpadStartupIssues(read){
 try{
  const expected=JSON.parse(read('package-lock.json')).packages['node_modules/cryptpad-server'].version;
  const installed=JSON.parse(read('node_modules/cryptpad-server/package.json'));
  if(expected && installed.version===expected &&
     read('node_modules/cryptpad-server/index.js').length &&
     read('node_modules/cryptpad-server/build/eviction.js').length)return [];
 }catch{ /* Missing or unreadable runtime input. Keep paths and contents private. */ }
 return ['CryptPad startup files missing or inconsistent with the lockfile. Verify dependencies before restarting.'];
}

export function reportIssues(name,report,hours,now=Date.now()){
 const issues=[],date=Date.parse(report?.completedAt||report?.date);
 if(!Number.isFinite(date)||date>now+300000||now-date>hours*3600000)issues.push(`${name}: missing/stale/invalid report`);
 if(!(name==='Weekly maintenance digest'?['relay-accepted']:['checked','passed']).includes(report?.status))issues.push(`${name}: failed or incomplete`);
 if(Array.isArray(report?.results))for(const r of report.results)if(r.status!=='passed')issues.push(`${name}: ${r.id} failed`);
 if(name==='Vulnerability scan'){
  if(!report?.images?.length||report.images.length!==report.expectedImages||report.images.some(x=>x.status!=='checked')||!report.host?.packages)issues.push('Vulnerability scan: runtime/OS coverage incomplete');
 }
 return issues;
}
// Apply the same decision identity and lifetime checks as the priorities
// reader. A retained queue can outlive a review between scheduled scans.
export function acceptedReview(row,now){
 const decision=row?.decision;
 if(!['mitigated','not-affected'].includes(row?.status)||!decision||
    typeof row.key!=='string'||!/^[a-f0-9]{64}$/.test(row.key)||
    decision.key!==row.key||decision.status!==row.status||
    typeof decision.reviewedAt!=='string'||typeof decision.expiresAt!=='string')return false;
 const reviewed=Date.parse(decision.reviewedAt),expires=Date.parse(decision.expiresAt);
 return reviewed<=now&&now<expires&&expires-reviewed<=30*86400000;
}

function pendingItems(queue,now){
 return queue.items.filter(x=>!acceptedReview(x,now));
}

// Separate explanations for the review workload from the alert fingerprint.
// Repeated package and target observations still require individual review.
export function queueBreakdown(queue,now=Date.now()){
 const pending=pendingItems(queue,now);
 const counts={firstSeen:0,replacement:0,expired:0,repeat:0,unverified:0,confirmed:0,unknown:0};
 const ids=new Map(),criticalIds=new Set(),newIds=new Set();
 const expiryDays=new Map();
 let expiringWeek=0;
 for(const x of queue.items){
  if(acceptedReview(x,now)){
   const remaining=Date.parse(x.decision?.expiresAt)-now;
   if(remaining>0&&remaining<=7*86400000){
    const day=new Date(now+remaining).toISOString().slice(0,10);
    expiryDays.set(day,(expiryDays.get(day)||0)+1);
    expiringWeek++;
   }
  }
 }
 for(const x of pending){
  if(x.id){
   if(!ids.has(x.id))ids.set(x.id,new Set());
   if(x.artifact)ids.get(x.id).add(x.artifact);
   if(x.severity==='CRITICAL')criticalIds.add(x.id);
  }
  if(x.status==='not-rechecked')counts.unverified++;
  else if(x.status==='confirmed')counts.confirmed++;
  else if(Date.parse(x.priorReviewExpiredAt)<=now||
      (['mitigated','not-affected'].includes(x.status)&&Date.parse(x.decision?.expiresAt)<=now))counts.expired++;
  else if(x.observation==='replacement')counts.replacement++;
  else if(x.observation==='first-seen'){
   counts.firstSeen++;
   if(x.id&&x.firstAdvisory===true)newIds.add(x.id);
  }else if(x.observation==='repeat')counts.repeat++;
  else counts.unknown++;
 }
 return {pending:pending.length,counts,expiringWeek,expiryDaysUTC:Object.fromEntries([...expiryDays].sort()),distinctIds:ids.size,criticalIds:criticalIds.size,
  firstSeenIds:newIds.size,multipleTargets:[...ids.values()].filter(set=>set.size>1).length};
}

export function queueContext(queue,now=Date.now()){
 if(!Array.isArray(queue?.items))return [];
 const b=queueBreakdown(queue,now),c=b.counts;
 const days=Object.entries(b.expiryDaysUTC).map(([day,count])=>day+' ('+count+')');
 const current=queue.status==='current'?'':'Coverage is incomplete. ';
 const plan=queue.busybox;
 const grouped=queue.status==='current'&&plan?.status==='planned'&&plan.scanDate===queue.scanDate;
 return [
  `${current}${b.pending} open records cover ${b.distinctIds} advisory IDs, including ${b.criticalIds} critical IDs. ${b.multipleTargets} IDs occur on multiple targets.`,
  `Of these records, ${c.expired} have expired reviews, ${c.replacement} follow artifact changes and ${c.repeat} repeat on the same target.`,
  c.unknown?'New findings cannot be counted reliably. '+c.unknown+' records lack comparison data.':
   `${c.firstSeen} records and ${b.firstSeenIds} advisory IDs are new compared with the previous complete scan.`,
  `${c.confirmed} records are confirmed and ${c.unverified} await a new check.`,
  ...(grouped?[`BusyBox preparation groups ${plan.units.reduce((n,x)=>n+x.keys.length,0)} records into ${plan.units.length} image repairs. ${plan.blocked.length} other images need manual review. No release is approved by this plan.`]:[]),
  `${b.expiringWeek} accepted reviews expire within seven days.`+(days.length?' UTC dates and counts are '+days.join(', ')+'.':''),
 ];
}

export function queueIssues(queue,scan,now=Date.now()){
 if(!queue||!Array.isArray(queue.items)||queue.scanDate!==(scan.completedAt||scan.date))return ['Security triage queue is missing, stale or incomplete'];
 const pending=pendingItems(queue,now);
 const critical=pending.filter(x=>x.severity==='CRITICAL').length,high=pending.filter(x=>x.severity==='HIGH').length;
 const overdue=pending.filter(x=>Date.parse(x.reviewBy)<now).length;
 const issues=queue.status==='current'?[]:['Security triage queue is incomplete; unverified targets remain open'];
 if(critical||high)issues.push(`Security review queue: ${critical} critical / ${high} high package-target findings; review required, not proof of exploitability`);
 if(overdue)issues.push(`Security review queue: ${overdue} findings past their triage target`);
 return issues;
}
// Exemptions are reviewed with the checklist. Runtime configuration and the
// probe response are observations, neither is allowed to lower expectations.
export function portalProbeIssues(report, checklist, enabled, now=Date.now()){
 const {lastVerifiedPublicServices:declared, disabledPortalProbes:disabled}=checklist;
 const valid=ids=>Array.isArray(ids)&&ids.every(id=>typeof id==='string'&&/^[a-z0-9-]+$/.test(id))&&new Set(ids).size===ids.length;
 if(!valid(declared)||!declared.length||!valid(disabled)||disabled.some(id=>!declared.includes(id))||disabled.length===declared.length)
   return ['Catalogue endpoint monitoring inventory invalid'];
 const expected=declared.filter(id=>!disabled.includes(id));
 const fresh=(value,ttl)=>{
  if(typeof value!=='string')return false;
  const stamp=Date.parse(value);
  return Number.isFinite(stamp)&&new Date(stamp).toISOString()===value&&stamp<=now&&now-stamp<=ttl;
 };
 const issues=[];
 if(!valid(enabled)||enabled.length!==expected.length||expected.some(id=>!enabled.includes(id))||disabled.some(id=>enabled.includes(id)))
  issues.push('Catalogue endpoint monitoring enablement mismatch');
 if(!fresh(report?.checkedAt,120000)||!Array.isArray(report.services))
  return [...issues,'Catalogue endpoint monitoring unavailable or stale'];
 const rows=new Map();
 let unexpected=false;
 for(const row of report.services){
  if(!expected.includes(row?.id)){unexpected=true;continue;}
  rows.set(row.id,rows.has(row.id)?null:row);
 }
 if(unexpected)issues.push('Catalogue endpoint monitoring unexpected identity');
 for(const id of expected){
  const row=rows.get(id);
  const ttl=id==='mumble'?600000:id==='redlib'?129600000:id==='priviblur'?900000:120000;
  if(!fresh(row?.checkedAt,ttl)||!['operational','unavailable','maintenance','degraded'].includes(row.status)){
   issues.push('Catalogue endpoint monitoring unknown: '+id);
  }else if(row.status==='unavailable'){
   issues.push('Catalogue endpoint check failed: '+id);
  }else if(row.status!=='operational'){
   issues.push('Catalogue endpoint '+row.status+': '+id);
  }
 }
 return issues;
}

// A rerun retains the original event. Only a first attempt demonstrates
// autonomous execution. A manual diagnostic still has a useful result.
function scheduledAttempt(run){
 return run?.event==='schedule'&&run.run_attempt===1;
}

// The general runs page can fail independently of the scheduled history.
// Retain the latter without claiming a complete read or exposing API errors.
export function collectExternalObservation(readers,clock=Date.now,previous=null){
 const unavailable='Cannot verify independent external monitoring schedule/results';
 const read=reader=>{try{return reader()}catch{return null}};
 const scheduled=read(readers.scheduled);
 if(!Array.isArray(scheduled?.workflow_runs))
  return {coverage:scheduledCoverage(null,clock(),previous),issues:[unavailable]};
 const workflow=read(readers.workflow),recent=read(readers.recent);
 const result=externalObservation(workflow,recent,scheduled,clock(),previous);
 if(!Array.isArray(recent?.workflow_runs)||!workflow?.state)result.issues.push(unavailable);
 return result;
}

export function externalObservation(workflow,recent,scheduled,now,previous){
 if(!Array.isArray(scheduled?.workflow_runs))throw Error('Monitoring history unavailable');
 const observed=Array.isArray(recent?.workflow_runs);
 const runs=observed?[...recent.workflow_runs,...scheduled.workflow_runs]:scheduled.workflow_runs;
 // Use the dedicated page once for interval accounting. Merging both pages
 // here could count the same scheduled completion twice.
 return {
  coverage:scheduledCoverage(scheduled.workflow_runs,now,previous),
  issues:externalIssues(workflow,{workflow_runs:runs},now,observed),
 };
}

export function externalIssues(workflow,runs,now=Date.now(),recentObserved=true){
 if(workflow?.state!=='active')return ['Independent external monitoring workflow is disabled or unavailable'];
 // Explicit notification drills aren't availability evidence.
 const completed=runs?.workflow_runs?.filter(r=>r.status==='completed'&&Date.parse(r.updated_at)<=now&&!/alert drill/i.test(r.display_title||''))||[];
 const fresh=r=>r&&Number.isFinite(Date.parse(r.updated_at))&&now-Date.parse(r.updated_at)<=90*60000&&Date.parse(r.updated_at)<=now;
 completed.sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at));
 const issues=[],latest=completed[0],scheduled=completed.find(scheduledAttempt);
 if(recentObserved){
  if(!fresh(latest))issues.push('Independent external monitoring has no recent completed run (90 minutes)');
  else if(latest.conclusion!=='success')issues.push('Independent external monitoring failed; inspect GitHub Actions');
 }
 // A manual diagnostic must not conceal a stalled autonomous schedule.
 if(!fresh(scheduled))issues.push('Independent external monitoring has no recent scheduled completion (90 minutes)');
 else if(scheduled.conclusion!=='success')issues.push('Independent scheduled monitoring failed; inspect GitHub Actions');
 return issues;
}
function beatTime(beat){
 const time=beat?.time;
 if(typeof time!=='string'||!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d+)?$/.test(time))return NaN;
 const value=time.replace(' ','T'),stamp=Date.parse(value+'Z');
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,19)===value.slice(0,19)?stamp:NaN;
}

export function localKumaIssues(monitors,health,now=Date.now()){
 if(!monitors.length||new Set(monitors.map(m=>m.id)).size!==monitors.length)
   throw Error('Invalid local monitor inventory');
 const issues=[];
 for(const {id,name} of monitors){
  const beat=health.heartbeatList?.[id]?.at(-1);
  const timestamp=beatTime(beat);
  if(!Number.isFinite(now)||!Number.isInteger(id)||!Number.isFinite(timestamp)||timestamp>now+300000||now-timestamp>20*60000)
    issues.push('Stale monitoring: '+name);
  else if(beat.status!==1)issues.push('Availability check failed: '+name);
 }
 return issues;
}

export function offsiteKumaIssues(page,health,targets,now=Date.now()){
 const monitors=page.publicGroupList.flatMap(group=>group.monitorList);
 const byName=new Map(monitors.map(m=>[m.name,m.id]));
 if(!targets.length||new Set(targets.map(t=>t.name)).size!==targets.length||
    targets.some(t=>!t.name||!Number.isFinite(t.interval)||t.interval<=0)||byName.size!==monitors.length||new Set(byName.values()).size!==monitors.length)
  throw Error('Invalid offsite monitor inventory');
 const issues=[];
 for(const {name,interval} of targets){
  const id=byName.get('Utilibre · '+name);
  const beat=health.heartbeatList?.[id]?.at(-1);
  const timestamp=beatTime(beat);
  const maxAge=Math.max(300,interval*3)*1000;
  if(!Number.isFinite(now)||!Number.isInteger(id)||!Number.isFinite(timestamp)||timestamp>now+300000||now-timestamp>maxAge)
   issues.push(`Independent offsite monitoring is missing or stale: ${name}`);
  else if(beat.status!==1)issues.push(`Independent external monitoring failed: ${name}`);
 }
 return issues;
}
export function unattendedIssues(unit,upgradeStamp,now=Date.now()){
 const issues=[];
 if(unit?.LoadState!=='loaded')return ['Unattended OS update unit is unavailable'];
 // A successful oneshot normally becomes inactive. Do not call that a failure.
 if(unit.ActiveState==='failed'||!unit.Result||unit.Result!=='success')issues.push('Native maintenance failed: apt-daily-upgrade.service');
 // This is APT's native stamp, written after unattended-upgrade returns success,
 // not evidence that every package was eligible or actually needed an update.
 if(!Number.isFinite(upgradeStamp)||upgradeStamp>now+300000||now-upgradeStamp>36*3600000)issues.push('Unattended OS update check has no recent success (36 hours)');
 return issues;
}
const MAIL_COOLDOWN=60*60*1000;
const ALERT_REPEAT=12*60*60*1000;
export function urgentIssue(issue){
 return /^(?:Availability check failed:|Stale monitoring:|Kuma heartbeat API|Catalogue endpoint (?:check failed:|monitoring)|Independent external monitoring|Independent offsite monitoring|Cannot verify independent external monitoring|Independent scheduled monitoring failed|Application disk|Available host memory|Native maintenance failed:|Off-host application backup)/.test(issue);
}
function incidentKey(message) {
  return message.replace(/\b\d+(?:\.\d+)?(?=\s|%|$)/g,'#');
}
export function alertState(previous,issues,now=Date.now()){
 const current=new Map(issues.map(issue=>[incidentKey(issue),issue]));
 const known=new Map(Object.entries(previous.incidents||{}));
 if(!previous.incidents){
  for(const [text,n] of Object.entries(previous.observed||{}))known.set(incidentKey(text),{text,n});
 }
 // Import acknowledgements from pre-migration state once.
 if(previous.alertedFingerprint && !previous.delivered){
  try{
   for(const text of JSON.parse(previous.alertedFingerprint)){
    const key=incidentKey(text);
    known.set(key,{...known.get(key),text,sent:previous.sentAt});
   }
  }catch{/* malformed old evidence cannot acknowledge an incident */}
 }
 const incidents={},confirmed=[],resolved=[];
 let urgentDue=false;
 for(const [key,text] of current){
   const old=known.get(key);
   const item={text,n:Math.min(2,(old?.n||0)+1),sent:old?.sent,clear:0};
   incidents[key]=item;
   if(item.n===2){
    confirmed.push(text);
    if(urgentIssue(text)&&(item.sent==null||now-item.sent>=ALERT_REPEAT))urgentDue=true;
   }
 }
 for(const [key,item] of known){
   if(current.has(key)||item.sent==null)continue;
   const clear=(item.clear||0)+1;
   incidents[key]={...item,n:0,clear};
   if(clear>=2)resolved.push(item.text);
 }
 confirmed.sort();
 const last=previous.lastMailAt??previous.sentAt;
 const ready=last==null||now-last>=MAIL_COOLDOWN;
 const active=Object.values(incidents).filter(i=>i.n===2);
 const reminder=active.some(i=>i.sent!=null&&now-i.sent>=ALERT_REPEAT);
 return {incidents,confirmed,resolved,observed:Object.fromEntries(active.map(i=>[i.text,i.n])),
   fingerprint:JSON.stringify(confirmed),urgent:confirmed.some(urgentIssue),
   healthyObserved:issues.length?0:(previous.healthyObserved||0)+1,
   due:ready&&active.length>0&&(urgentDue||reminder||!Object.values(incidents).some(i=>i.sent!=null)),
   recovered:ready&&resolved.length>0};
}

export function recordDelivery(previous, observation, send, now=Date.now()){
 const state={...previous,...observation};
 if(!observation.due&&!observation.recovered)return state;
 send(observation.confirmed,observation.resolved);
 const incidents={};
 for(const [key,item] of Object.entries(observation.incidents)){
  if(item.clear>=2)continue;
  incidents[key]=item.n===2?{...item,sent:now}:item;
 }
 return {...state,incidents,delivered:true,humanAcknowledged:null,alertedFingerprint:observation.confirmed.length?observation.fingerprint:'',
   sentAt:now,lastMailAt:now};
}

export const requiredJobs = [
 'backup','account-backup','addy-backup','beaverhabits-backup','calendar-backup','chhoto-backup',
 'community-backup','donetick-backup','family-chess-backup','kitchenowl-backup','newsletters-backup',
 'pack-backup','projects-backup','records-backup','simplelogin-backup','spliit-backup','storagebox-backup',
 'trip-backup','wishlist-backup','retention','recovery-check','security-review',
];
export function jobHealthy(id,timer,service,now=Date.now()){
 const limit=(id==='recovery-check'?192:36)*3600000;
 const fresh=time=>Number.isFinite(Date.parse(time))&&now>=Date.parse(time)&&now-Date.parse(time)<limit;
 if(timer?.LoadState!=='loaded'||timer.UnitFileState!=='enabled'||timer.ActiveState!=='active'||!fresh(timer.LastTriggerUSec)
  ||service?.LoadState!=='loaded'||service.Result!=='success'||!fresh(service.ExecMainStartTimestamp)||
    Date.parse(service.ExecMainStartTimestamp)<Date.parse(timer.LastTriggerUSec))return false;
 if(['activating','active'].includes(service.ActiveState))return now-Date.parse(service.ExecMainStartTimestamp)<2*3600000;
 return service.ActiveState==='inactive'&&fresh(service.ExecMainExitTimestamp)&&
   Date.parse(service.ExecMainExitTimestamp)>=Date.parse(timer.LastTriggerUSec)&&
   Date.parse(service.ExecMainExitTimestamp)>=Date.parse(service.ExecMainStartTimestamp);
}
// Persist a bounded per-job history in the same atomic record as alert state.
// A failed or still-running job never advances its successful completion.
export function jobObservation(id,timer,service,previous={},now=Date.now()){
 const healthy=jobHealthy(id,timer,service,now);
 const stamp=value=>Number.isFinite(Date.parse(value))&&Date.parse(value)<=now?Date.parse(value):null;
 const attempt=stamp(service?.ExecMainStartTimestamp);
 const complete=healthy&&service.ActiveState==='inactive';
 return {healthy,trigger:stamp(timer?.LastTriggerUSec),attempt:attempt??previous.attempt??null,
   lastUnverifiedAt:healthy?previous.lastUnverifiedAt??null:now,
   lastSuccess:complete?stamp(service.ExecMainExitTimestamp):previous.lastSuccess??null,
   state:complete?'passed':healthy?'running':'unverified'};
}
export function expiryHealthy(record,expected,policy,now=Date.now()){
 const ids=new Set(expected);
 const end=Date.parse(record?.date),start=Date.parse(record?.start);
 return record?.policy===policy&&record.status==='passed'&&end>=start&&end<=now&&now-end<36*3600000&&
   Array.isArray(record.result)&&record.result.length===ids.size&&record.result.every(row=>
    row?.held===0&&row.blocked===false&&ids.delete(row.id));
}

// A manual --check/--stage report cannot conceal a missing scheduled --apply run.
export function redlibUpdateIssues(report,now=Date.now()){
 const issues=[],date=Date.parse(report?.completedAt);
 if(!Number.isFinite(date)||date>now+300000||now-date>36*3600000)issues.push('Redlib updater: daily report is missing, stale or invalid');
 if(report?.mode!=='--apply')issues.push('Redlib updater: scheduled application check is unverified');
 if(report?.status==='review-required')issues.push('Redlib updater: new upstream revision needs compatibility and patch review');
 else if(report?.status==='failed'&&report.upstreamStatus===403)issues.push('Redlib browsing unavailable: Reddit denied content requests (HTTP 403)');
 else if(!['up-to-date','updated'].includes(report?.status))issues.push('Redlib updater: failed or requires recovery review');
 if(report?.publicStatusPublished===false)issues.push('Redlib updater: public browsing report was not refreshed');
 if(['up-to-date','updated'].includes(report?.status)&&report?.browsing?.passed!==true)issues.push('Redlib updater: useful browsing check is incomplete');
 return issues;
}

export function privatebinUpdateIssues(report,now=Date.now()){
 const issues=[],date=Date.parse(report?.completedAt);
 if(!Number.isFinite(date)||date>now+300000||now-date>14*3600000)issues.push('PrivateBin updater: report is missing, stale or invalid');
 if(report?.mode!=='--apply')issues.push('PrivateBin updater: scheduled application check is unverified');
 if(report?.status==='review-required')issues.push('PrivateBin updater: release requires compatibility or security review');
 else if(!['up-to-date','updated'].includes(report?.status))issues.push('PrivateBin updater: failed or requires recovery review');
 return issues;
}

// Evaluate completed scheduler slots independently of a current spot check.
// Times and tolerances use milliseconds. A missing slot never counts as uptime.
export function monitorWindow(plan, rows, current, now) {
 const {start,interval,identity,ttl,backlogLimit}=plan;
 if(!identity||![now,start,interval,backlogLimit].every(Number.isSafeInteger)||
    start>=now||interval<=0||backlogLimit<=0||(now-start)%interval!==0||!Array.isArray(rows))
   throw Error('Invalid observation plan');
 const {samples,gaps}=scheduledSlots(rows,start,interval,now,identity);
 let failed=samples.includes('fail');
 let missing=!samples.length||samples.some(s=>s!=='pass');
 for(const name of ['heartbeat','output','lastSuccess']){
   const value=current?.[name];
   if(!Number.isFinite(value)||!Number.isFinite(ttl?.[name])||ttl[name]<=0)missing=true;
   else if(value>now||now-value>=ttl[name])failed=true;
 }
 if(current?.identity==null||typeof current?.ok!=='boolean'||!Number.isFinite(current.backlogAge))missing=true;
 if((current?.identity!=null&&current.identity!==identity)||current?.ok===false||
    current?.backlogAge<0||current?.backlogAge>=backlogLimit)failed=true;
 if(['failed','interrupted'].includes(current?.latest)||current?.delivery==='failed')failed=true;
 if(current?.latest!=='complete'||!['none_required','acknowledged'].includes(current.delivery))missing=true;
 return {samples,gaps,current:current?.ok??null,humanAcknowledged:current?.delivery==='acknowledged'?true:null,
   status:failed?'fail':missing?'unknown':'pass'};
}

function scheduledSlots(rows,start,interval,now,identity){
 const slots=new Map();
 for(const row of rows){
   if(row?.event!=='schedule'||!Number.isFinite(row.at)||row.at<start||row.at>=now)continue;
   const slot=Math.floor((row.at-start)/interval);
   const result=(identity!=null&&row.identity!==identity)||row.status==='failed'?'fail':row.status==='passed'?'pass':'unknown';
   if(!slots.has(slot)||result==='fail')slots.set(slot,result);
   else if(slots.get(slot)!=='fail')slots.set(slot,'unknown');
 }
 const size=Math.floor((now-start)/interval);
 const samples=Array.from({length:size},(_,i)=>slots.get(i)??'missing');
 const gaps=samples.flatMap((s,i)=>s==='missing'?[start+i*interval]:[]);
 return {samples,gaps};
}

// The public workflow is scheduled at :07, :22, :37 and :52. Show the six
// closed slots alongside the 90-minute alert. A gap means no completion was
// observed in the available page of runs, never a measured outage.
export function scheduledCoverage(runs,now=Date.now(),previous=null){
 if(!Number.isSafeInteger(now))throw Error('Missing observation time');
 const interval=15*60000,offset=7*60000;
 const end=Math.floor((now-offset)/interval)*interval+offset;
 const start=end-6*interval;
 const observed=Array.isArray(runs);
 const rows=(observed?runs:[]).filter(r=>scheduledAttempt(r)&&r.status==='completed'&&!/alert drill/i.test(r.display_title||''))
   .map(r=>({event:r.event,at:Date.parse(r.updated_at),status:r.conclusion==='success'?'passed':'failed'}));
 const {samples}=scheduledSlots(rows,start,interval,end);
 // Reruns and pagination can remove an earlier failure from the returned
 // page. Carry only the worst evidence for overlapping closed slots. Never
 // borrow a prior pass to fill missing observations.
 const validPrior=Number.isSafeInteger(previous?.start)&&previous.start<=start&&
   (start-previous.start)%interval===0&&previous.end===previous.start+6*interval&&
   Array.isArray(previous.samples)&&previous.samples.length===6;
 const prior=validPrior?previous:null;
 const priorSlot=at=>Number.isSafeInteger(at)&&at>=0&&at<prior.end&&(prior.end-at)%interval===0?at:null;
 let lastFailedSlot=priorSlot(prior?.lastFailedSlot);
 let lastGapSlot=priorSlot(prior?.lastGapSlot);
 // A failed API call tells us nothing about the six individual jobs. Leave
 // them unobserved, so a later successful read can supply the missing facts.
 // Older snapshots represented an unavailable API as six missing jobs.
 if(!observed)samples.fill('unobserved');
 const reliableGaps=prior?.observed===true||Number.isSafeInteger(lastGapSlot);
 const gaps=[];
 for(let i=0;i<samples.length;i++){
   const at=start+i*interval;
   const earlier=prior?.samples[(at-prior.start)/interval];
   const priorGap=reliableGaps&&(earlier==='missing'||(Array.isArray(prior.gaps)&&prior.gaps.includes(at)));
   if(priorGap||(samples[i]==='missing'&&earlier!=='fail')){
     gaps.push(at);
     lastGapSlot=Math.max(lastGapSlot??at,at);
   }
   if(earlier==='fail')samples[i]='fail';
   else if(['unobserved','pass'].includes(samples[i])){
     if(priorGap)samples[i]='missing';
     else if(earlier==='unknown')samples[i]='unknown';
   }
   if(samples[i]==='fail')lastFailedSlot=Math.max(lastFailedSlot??at,at);
 }
 const worst=samples.includes('fail')?'failed':samples.every(s=>s==='pass')&&!gaps.length?'passed':'unknown';
 return {start,end,samples,gaps,worst,observed,lastFailedSlot,lastGapSlot};
}
