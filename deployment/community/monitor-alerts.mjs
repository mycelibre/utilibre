// Read Kuma's public heartbeat API locally; deliver notifications from the host.
// Nodemailer's DNS resolver ignores Docker /etc/hosts for this private relay.
// Host STARTTLS keeps certificate verification enabled, without patching Kuma.
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync,statfsSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {sendOperatorMail} from '../maintenance/mail.mjs';
import {classes,requireAttempt,checkReceipts} from '../storagebox/local-retention.mjs';
import {policy} from '../storagebox/completion.mjs';
import {recordDelivery,requiredJobs,jobObservation,expiryHealthy,reportIssues,queueContext,queueIssues,externalIssues,offsiteKumaIssues,unattendedIssues,alertState,redlibUpdateIssues,privatebinUpdateIssues,cryptpadStartupIssues} from '../maintenance/report-health.mjs';
import {priorityContext} from '../maintenance/priorities/context.mjs';
import {collect as collectReleaseHealth, reportIssues as releaseIssuesFor, notifyReleaseIssues} from './service-recovery.mjs';
import {editors, journeyIssue, readJourney} from './editor-journey-result.mjs';
import {uncoveredServices} from './external-kuma/generate.mjs';
const directory='/var/lib/utilibre-monitor-alerts',file=`${directory}/state.json`;
// Validate live observations without sending mail or acknowledging alert state.
const checkOnly=process.argv.includes('--check-only');
mkdirSync(directory,{recursive:true,mode:0o700});
const previous=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{};
function saveAlertState(state){
  writeFileSync(`${file}.tmp`,JSON.stringify(state)+'\n',{mode:0o600});
  renameSync(`${file}.tmp`,file);
}
const issues=[];
let securityContext=[];
async function json(path){
  const response=await fetch(`http://127.0.0.1:3135/api/status-page/${path}`,{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Monitoring API unavailable');
  return response.json();
}
try{
  const [page,health]=await Promise.all([json('utilibre'),json('heartbeat/utilibre')]);
  const monitors=page.publicGroupList.flatMap(group=>group.monitorList);
  if(!monitors.length)throw Error('No public monitors');
  for(const monitor of monitors){
    const beat=health.heartbeatList?.[monitor.id]?.at(-1);
    const timestamp=beat?Date.parse(beat.time.replace(' ','T')+'Z'):NaN;
    if(!beat||!Number.isFinite(timestamp)||Date.now()-timestamp>20*60*1000)issues.push(`Stale monitoring: ${monitor.name}`);
    else if(beat.status!==1)issues.push(`Availability check failed: ${monitor.name}`);
  }
  console.log(`Read ${monitors.length} status-page monitors.`);
}catch{issues.push('Kuma heartbeat API is unavailable or invalid')}
// Reuse the portal's complete configured probe list, including static tools
// that share a gateway. These are application probes, not visitor requests.
try{
 const response=await fetch('http://10.10.1.43:4173/api/status',{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Portal probes unavailable');
 const report=await response.json(),date=Date.parse(report.checkedAt);
 const expected=new Set(JSON.parse(readFileSync(new URL('./delivery-checklist.json',import.meta.url),'utf8')).lastVerifiedPublicServices);
 if(!Array.isArray(report.services)||report.services.length!==expected.size||report.services.some(row=>!expected.delete(row.id))||!Number.isFinite(date)||Date.now()-date>20*60000||date>Date.now())throw Error('Invalid portal probes');
 for(const item of report.services){
  if(!/^[a-z0-9-]+$/.test(item.id))throw Error('Invalid probe identity');
  if(item.status!=='operational')issues.push(`Catalogue endpoint check failed: ${item.id}`);
 }
 console.log(`Read ${report.services.length} configured catalogue endpoint probes.`);
}catch{issues.push('Catalogue endpoint monitoring unavailable or stale')}
const disk=statfsSync('/opt/utilibre');
// Warn while there is still room for a large release build and a recovery copy.
if(disk.bavail*disk.bsize<60*1024**3)issues.push('Application disk has less than 60 GiB free; review build artifacts and backups');
if(disk.files&&disk.ffree/disk.files<0.05)issues.push('Application disk has less than 5% free inodes');
const memory=Object.fromEntries([...readFileSync('/proc/meminfo','utf8').matchAll(/^(\w+):\s+(\d+)/gm)].map(([,name,value])=>[name,Number(value)]));
if(memory.MemAvailable/memory.MemTotal<0.05)issues.push('Available host memory is below 5%');
// Service state only: no form/document counts, paths or user activity.
function readUnit(unit){
 const fields='LoadState,UnitFileState,ActiveState,Result,ExecMainStartTimestamp,ExecMainExitTimestamp,LastTriggerUSec';
 const output=execFileSync('systemctl',['show',unit,'--property='+fields],{encoding:'utf8',timeout:3000,env:{PATH:process.env.PATH,LC_ALL:'C',TZ:'UTC'}});
 return Object.fromEntries(output.trim().split('\n').map(line=>line.split('=')));
}
const jobs={};
for(const id of requiredJobs){
 const name='utilibre-'+id;
 try{
  jobs[id]=jobObservation(id,readUnit(name+'.timer'),readUnit(name+'.service'),previous.jobs?.[id]);
 }catch{jobs[id]=jobObservation(id,null,null,previous.jobs?.[id]);}
 if(jobs[id].healthy)continue;
 issues.push('Native maintenance failed: '+name);
}
const evidence=path=>JSON.parse(readFileSync(path,'utf8'));
try{
 if(!expiryHealthy(evidence('/var/lib/utilibre-maintenance/retention.json'),classes.map(x=>x.id),policy))throw Error();
}catch{issues.push('Native maintenance failed: expiry evidence missing, held or overdue');}
for(const unit of new Set(['utilibre-pack-forms-maintenance.service','utilibre-maintenance-review.service','utilibre-searx-update.service','utilibre-redlib-update.service','utilibre-privatebin-update.service','utilibre-security-review.service','utilibre-journeys.service','utilibre-recovery-check.service','utilibre-maintenance-digest.service','utilibre-disk-reclaim.service'])) {
  if(!existsSync(`/etc/systemd/system/${unit}`))continue;
  try {
    const result=execFileSync('systemctl',['show',unit,'--property=Result','--value'],{encoding:'utf8',timeout:5000}).trim();
    if(result&&result!=='success')issues.push(`Native maintenance failed: ${unit}`);
  } catch {issues.push(`Cannot inspect native maintenance: ${unit}`)}
}
// Protecting local repairs must not silently stop unrelated native OS updates.
// Watch only after this host's guard is activated; no package/log contents read.
if(existsSync('/etc/systemd/system/apt-daily-upgrade.service.d/utilibre-protected-packages.conf')){
 try{
  const text=execFileSync('systemctl',['show','apt-daily-upgrade.service','--property=LoadState,ActiveState,Result'],{encoding:'utf8',timeout:5000});
  const unit=Object.fromEntries(text.trim().split('\n').map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)];}));
  let stamp=NaN;try{stamp=statSync('/var/lib/apt/periodic/upgrade-stamp').mtimeMs;}catch{/* Missing is not successful. */}
  issues.push(...unattendedIssues(unit,stamp));
 }catch{issues.push('Cannot inspect protected unattended OS updates');}
}
for(const [file,name,hours,unit]of [
 ['security.json','Vulnerability scan',36,'utilibre-security-review'],
 ['journeys.json','Synthetic task checks',36,'utilibre-journeys'],
 ['recovery.json','Restore rehearsal',8*24,'utilibre-recovery-check'],
 ['digest.json','Weekly maintenance digest',8*24,'utilibre-maintenance-digest'],
]){
 if(!existsSync(`/etc/systemd/system/${unit}.service`))continue;
 try{
  const report=JSON.parse(readFileSync('/var/lib/utilibre-maintenance/'+file,'utf8'));
  issues.push(...reportIssues(name,report,hours));
  if(file==='security.json'){
   const queue=JSON.parse(readFileSync('/var/lib/utilibre-maintenance/security-queue.json','utf8'));
   const alerts=queueIssues(queue,report);
   issues.push(...alerts);
   // Context belongs in an existing notification only. It must not change
   // escalation, repeat timing or recovery detection.
   if(alerts.length&&queue.scanDate===(report.completedAt||report.date))securityContext=[...queueContext(queue),...priorityContext(queue)];
  }
 }
 catch{issues.push(`${name}: report unavailable`);}
}
// The offsite VM runs its own schedule. Verify every configured check directly.
let offsiteHealthy=false;
try{
 const {targets}=JSON.parse(readFileSync(new URL('./external-kuma/targets.json',import.meta.url),'utf8'));
 const offsiteJson=async(path)=>{
  const response=await fetch(`https://status.utilibre.org/api/status-page/${path}`,{
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Offsite status API unavailable');
  return response.json();
 };
 const [page,heartbeats]=await Promise.all([offsiteJson('utilibre'),offsiteJson('heartbeat/utilibre')]);
 const offsite=offsiteKumaIssues(page,heartbeats,targets);
 issues.push(...offsite);
 offsiteHealthy=offsite.length===0;
 console.log(`Offsite heartbeats healthy for ${targets.length-offsite.length} of ${targets.length} expected monitors.`);
}catch{issues.push('Independent offsite monitoring API is unavailable or invalid');}
try{
 const response=await fetch('http://10.10.1.43:4173/_portal/config',{signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Public catalogue configuration unavailable');
 const {targets}=JSON.parse(readFileSync(new URL('./external-kuma/targets.json',import.meta.url),'utf8'));
 const config=await response.json();
 for(const id of uncoveredServices(config,targets))issues.push(`Independent offsite monitoring coverage missing: ${id}`);
 if(config.enabledServices.includes('cryptpad')){
  issues.push(...cryptpadStartupIssues(path=>readFileSync('/opt/utilibre/src/cryptpad/'+path,'utf8')));
 }
}catch{issues.push('Cannot compare the public catalogue with offsite monitoring coverage');}
// Preserve GitHub content-probe failures. An independently healthy Kuma
// schedule covers missing GitHub cron deliveries, which remain in the journal.
try{
 const base='repos/mycelibre/utilibre/actions/workflows/independent-availability.yml';
 const query=p=>JSON.parse(execFileSync('gh',['api',p],{encoding:'utf8',timeout:10000,maxBuffer:512*1024}));
 const workflow=query(base),recent=query(base+'/runs?per_page=10');
 const scheduled=query(base+'/runs?event=schedule&status=completed&per_page=1');
 for(const issue of externalIssues(workflow,{workflow_runs:[...(recent.workflow_runs||[]),...(scheduled.workflow_runs||[])]})){
  if(offsiteHealthy&&issue.includes('has no recent'))console.log('GitHub Actions: '+issue);
  else issues.push(issue);
 }
}catch{issues.push('Cannot verify independent external monitoring schedule/results');}
{
  try {
    const status=JSON.parse(readFileSync('/opt/utilibre/storagebox/private/last-success.json','utf8'));
    requireAttempt(status,evidence('/opt/utilibre/storagebox/private/upload-attempt.json'));
    checkReceipts(status,evidence('/var/lib/utilibre-maintenance/recovery.json'),Date.now());
    const date=Date.parse(status.date);
    if(status.status!=='uploaded-and-metadata-checked'||!Number.isFinite(date)||date>Date.now()+300000)issues.push('Off-host application backup confirmation is invalid');
    else if(Date.now()-date>36*3600000)issues.push('Off-host application backup is older than 36 hours');
  } catch {issues.push('Off-host application backup confirmation unavailable')}
}
if(existsSync('/etc/systemd/system/utilibre-maintenance-review.service')) {
  try {
    const report=JSON.parse(readFileSync('/var/lib/utilibre-maintenance/latest.json','utf8'));
    const date=Date.parse(report.date);
    if(!Number.isFinite(date)||date>Date.now()+300000||Date.now()-date>36*3600000)issues.push('Upstream release/advisory review is stale or invalid');
    if(!Array.isArray(report.results)||!report.results.length)throw Error('Empty maintenance report');
    const failed=report.results.filter(item=>item.status!=='checked'||item.advisories?.coverage==='unavailable');
    if(failed.length)issues.push(`Upstream review incomplete for ${failed.length} projects; inspect /var/lib/utilibre-maintenance/latest.json`);
    for(const item of report.results)if(item.advisories?.needsReview?.some(a=>['critical','high'].includes(a.severity)))issues.push(`Published security advisory needs review: ${item.project}`);
  }catch{issues.push('Upstream release/advisory report is unavailable')}
}
if(existsSync('/etc/systemd/system/utilibre-redlib-update.service')) {
 try{issues.push(...redlibUpdateIssues(JSON.parse(readFileSync('/var/lib/utilibre-maintenance/redlib-update/last-run.json','utf8'))));}
 catch{issues.push('Redlib updater: daily report unavailable');}
}
if(existsSync('/etc/systemd/system/utilibre-privatebin-update.service')) {
 try{issues.push(...privatebinUpdateIssues(JSON.parse(readFileSync('/var/lib/utilibre-privatebin-updater/last-run.json','utf8'))));}
 catch{issues.push('PrivateBin updater: report unavailable');}
}
issues.sort();
const releasesEnabled=existsSync('/etc/systemd/system/utilibre-service-recovery.service');
let releaseIssues=[];
if(releasesEnabled){
 try{
  const releaseReport=JSON.parse(readFileSync('/var/lib/utilibre-service-recovery/latest.json','utf8'));
  releaseIssues=releaseIssuesFor(releaseReport);
 }catch{releaseIssues=releaseIssuesFor(null);}
 for(const editor of editors){
  const sample=await readJourney(editor).catch(()=>null);
  const issue=journeyIssue(editor,sample);
  if(issue)releaseIssues.push(issue);
  if(checkOnly)console.log(`Last scheduled browser journey: ${editor} ${sample?.checks?.journey??'unavailable'}`);
 }
}
if(checkOnly){
 try{
  const live=await collectReleaseHealth();
  for(const [id,service] of Object.entries(live.services)){
   for(const [zone,observation] of [['public',service.public],['origin',service.origin]]){
    for(const [check,status] of Object.entries(observation.checks)){
     if(status!=='ok')console.log(`Read-only release probe: ${id} ${zone} ${check}: ${status}`);
    }
   }
  }
 }catch{releaseIssues.push('Read-only release probes could not complete');}
}
const observation=alertState(previous,issues);
const test=process.argv.includes('--test');
let releaseAvailability=previous.releaseAvailability, releaseMailFailed=false;
if(releasesEnabled&&!checkOnly&&!test){
 try{
  releaseAvailability=notifyReleaseIssues(releaseAvailability,releaseIssues,{
   send:sendOperatorMail,
   acknowledge:accepted=>{
    saveAlertState({...previous,releaseAvailability:accepted});
    console.log('Release availability notification accepted by the verified-TLS SMTP relay.');
   },
  });
 }catch{
  console.error('Release availability notification or acknowledgement failed; will retry.');
  releaseMailFailed=true;
 }
}
if(!checkOnly){
 const base={...previous,jobs,releaseAvailability,checkedAt:Date.now()};
 if(test)sendOperatorMail('Utilibre monitoring test','Verified monitoring mail test.');
 else{
  // Persist confirmations before SMTP. Only an accepted message advances delivery.
  saveAlertState({...base,...observation});
  const state=recordDelivery(base,observation,(active,resolved)=>{
    const subject=active.length?'Utilibre service attention needed':'Utilibre monitoring recovered';
    sendOperatorMail(subject,[...active,...resolved.map(text=>'Cleared: '+text),...securityContext].join('\n'));
  });
  saveAlertState(state);
 }
}
if(checkOnly){console.log('Read-only check: no mail sent and no alert state changed.');for(const issue of [...issues,...releaseIssues])console.log(issue);}
if(releaseMailFailed)process.exitCode=1;
const issueCount=issues.length+releaseIssues.length;
console.log(issueCount?`${issueCount} issue(s) in current monitoring results.`:'All observed monitors and resource thresholds are healthy.');
