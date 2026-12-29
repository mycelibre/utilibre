import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imageInventory,summarize,registryFallback,scanOptions,scannerManifestName,imageScanStatus,inventoryFormat,diskPreflight,failureSummary} from './security-review.mjs';
import {reportIssues,queueIssues,externalIssues,offsiteKumaIssues,unattendedIssues,alertState,privatebinUpdateIssues,cryptpadStartupIssues} from './report-health.mjs';
import {validateDecision,applyDecisions} from './triage.mjs';
import {findingsQueue,retainUnrechecked,recheckedTarget,queueCounts} from './build-queue.mjs';
import {probe,validResponse,targets} from './check-external.mjs';
const now=Date.parse('2026-10-11T12:00:00Z');
test('CryptPad can still look healthy after losing its startup files',()=>{
 const files={
  'package-lock.json':JSON.stringify({packages:{'node_modules/cryptpad-server':{version:'1.0.0'}}}),
  'node_modules/cryptpad-server/package.json':'{"version":"1.0.0"}',
  'node_modules/cryptpad-server/index.js':'throw Error("must never execute")',
  'node_modules/cryptpad-server/build/eviction.js':'module.exports = {}'
 };
 assert.deepEqual(cryptpadStartupIssues(p=>files[p]),[]);
 for(const path of Object.keys(files)){
  const result=cryptpadStartupIssues(p=>{if(p===path)throw Error('private details');return files[p]});
  assert.equal(result.length,1);
  assert.doesNotMatch(result[0],/private details/);
 }
 assert.equal(cryptpadStartupIssues(p=>p.endsWith('/package.json')?'{"version":"1.1.0"}':files[p]).length,1);
 assert.equal(cryptpadStartupIssues(p=>p.endsWith('index.js')?'':files[p]).length,1);
});
test('security disk preflight retains its floor and identifies a non-start without clearance',()=>{
 const low=diskPreflight({bavail:7*1024**2,bsize:1024});
 assert.equal(low.passed,false);assert.match(failureSummary('disk-preflight',low),/7.00 GiB free; 8 GiB required/);
 assert.match(failureSummary('disk-preflight',low),/Previous findings remain unverified/);
 assert.equal(diskPreflight({bavail:8*1024**2,bsize:1024}).passed,true);
 assert.throws(()=>diskPreflight({bavail:NaN,bsize:4096}));
 assert.match(failureSummary('advisory-database'),/advisory-database; no security clearance/);
});
test('Docker collection itself requests only three non-sensitive inventory fields',()=>{
 assert.deepEqual([...inventoryFormat.matchAll(/\{\{json ([^}]+)\}\}/g)].map(m=>m[1]),['.Name','.Image','.Config.Image']);
 assert(!/Env|Mounts|Labels|\.Config\}\}/.test(inventoryFormat));
});
test('reviewed replacement npm locks keep the scanner-recognized filename',()=>{
 assert.equal(scannerManifestName('deployment/bookplate/security-package-lock.json'),'package-lock.json');
 assert.equal(scannerManifestName('portal/package-lock.json'),'package-lock.json');
 assert.equal(scannerManifestName('example/yarn.lock'),'yarn.lock');
 assert.equal(scannerManifestName('deployment/maintenance/auth-python-requirements.txt'),'requirements.txt');
 assert.equal(scannerManifestName('deployment/maintenance/linkding-python-requirements.txt'),'requirements.txt');
});
test('runtime images deduplicate by immutable ID, exclude other projects and omit environment',()=>{
 const id='sha256:'+'a'.repeat(64);
 const rows=['/utilibre-a','/utilibre-b','/unrelated'].map(Name=>({Name,Image:id,Config:{Image:'test:v1',Env:['SECRET=no']}}));
 const result=imageInventory(rows);assert.equal(result.length,1);assert.equal(result[0].containers.length,2);assert(!JSON.stringify(result).includes('SECRET'));
 assert.throws(()=>imageInventory([{...rows[0],Image:'latest'}]));
});
test('scanner summaries retain unfixed findings and distinguish package inventory from vulnerabilities',()=>{
 const result=summarize({Metadata:{OS:{EOSL:true}},Results:[{Type:'debian',Packages:[{},{}],Vulnerabilities:[{VulnerabilityID:'CVE-test',Severity:'HIGH',PkgName:'x',InstalledVersion:'1'}]}]});
 assert.equal(result.packages,2);assert.equal(result.counts.HIGH,1);assert.equal(result.findings[0].fixed,null);assert(result.eosl);
});
test('language packages cannot conceal a missing identified distribution inventory',()=>{
 const partial=summarize({Metadata:{OS:{Family:'debian',Name:'13.7'}},Results:[{Class:'os-pkgs',Type:'debian'},{Class:'lang-pkgs',Type:'jar',Packages:[{}]}]});
 assert.equal(partial.packages,1);assert.equal(partial.os.inventory,'missing');assert.equal(imageScanStatus(partial),'incomplete');
 const complete=summarize({Metadata:{OS:{Family:'alpine'}},Results:[{Class:'os-pkgs',Packages:[{}]}]});
 assert.equal(imageScanStatus(complete),'checked');
 assert.equal(imageScanStatus(summarize({Results:[]})),'incomplete');
 const standalone=summarize({Results:[{Class:'lang-pkgs',Type:'gobinary',Packages:[{}]}]});
 assert.equal(standalone.os.inventory,'not-detected');assert.equal(imageScanStatus(standalone),'checked');
});
test('stale, future, missing and failed reports are not healthy',()=>{
 for(const report of [null,{status:'passed',date:'bad'},{status:'passed',date:'2026-10-01'},{status:'passed',date:'2026-10-12'},{status:'failed',date:new Date(now).toISOString()}])assert(reportIssues('Tasks',report,36,now).length);
 assert.deepEqual(reportIssues('Tasks',{status:'passed',date:new Date(now).toISOString(),results:[{id:'export',status:'passed'}]},36,now),[]);
});
test('successful inactive native OS-update oneshot is not a failed service',()=>{
 assert.deepEqual(unattendedIssues({LoadState:'loaded',ActiveState:'inactive',Result:'success'},now-3600000,now),[]);
});
test('unattended guard failure alerts even when the preceding update stamp is fresh',()=>{
 assert.deepEqual(unattendedIssues({LoadState:'loaded',ActiveState:'failed',Result:'exit-code'},now-3600000,now),['Native maintenance failed: apt-daily-upgrade.service']);
 assert(unattendedIssues({LoadState:'not-found'},now,now).some(x=>x.includes('unavailable')));
});
test('unattended native freshness cannot be manufactured from an inactive success result',()=>{
 for(const stamp of [NaN,now-37*3600000,now+600000])assert(unattendedIssues({LoadState:'loaded',ActiveState:'inactive',Result:'success'},stamp,now).some(x=>x.includes('36 hours')));
});
test('empty inventory cannot pass a vulnerability scan',()=>{
 assert(reportIssues('Vulnerability scan',{status:'checked',date:new Date(now).toISOString(),images:[],host:{packages:0}},36,now).length);
});
test('changing findings do not mail repeatedly; ongoing problems repeat after 12 hours',()=>{
 const first=alertState({},['A','B'],now);assert.equal(first.due,false);
 const second=alertState(first,['A','C'],now+300000);assert.equal(second.due,true);assert.deepEqual(second.confirmed,['A']);
 const acknowledged={...second,alertedFingerprint:second.fingerprint,alertedUrgent:false,sentAt:now+300000,lastMailAt:now+300000};
 const changed=alertState(acknowledged,['A','C'],now+600000);
 assert.equal(changed.due,false);
 assert.equal(alertState({...acknowledged,...changed},['A','C','D'],now+900000).due,false);
 assert.equal(alertState(acknowledged,['A'],now+12*3600000+300000).due,true);
});
test('a new service failure escalates after cooldown, but changing failures do not flood mail',()=>{
 const previous={observed:{'Published security advisory needs review: Penpot':2},alertedFingerprint:JSON.stringify(['Published security advisory needs review: Penpot']),sentAt:now,lastMailAt:now};
 const issue='Availability check failed: PDF';
 const first=alertState(previous,[issue],now+300000);assert.equal(first.due,false);
 const second=alertState({...previous,...first},[issue],now+600000);assert.equal(second.due,false);
 const escalated=alertState({...previous,...second},[issue],now+3600000);assert.equal(escalated.due,true);
 const acknowledged={...escalated,alertedFingerprint:escalated.fingerprint,alertedUrgent:true,sentAt:now+3600000,lastMailAt:now+3600000};
 assert.equal(alertState(acknowledged,[issue,'Availability check failed: QR'],now+3900000).due,false);
});
test('recovery needs two clean checks and obeys the same mail cooldown',()=>{
 const initial={alertedFingerprint:JSON.stringify(['A']),sentAt:now,lastMailAt:now};
 const first=alertState(initial,[],now+300000);assert.equal(first.recovered,false);
 const second=alertState({...initial,...first},[],now+600000);assert.equal(second.recovered,false);
 const later=alertState({...initial,...second},[],now+3600000);assert.equal(later.recovered,true);
 const recovered={...later,alertedFingerprint:'',sentAt:now+3600000,lastMailAt:now+3600000};
 assert.equal(alertState(recovered,[],now+3900000).recovered,false);
 assert.equal(alertState({...recovered,observed:{A:1}},['A'],now+3900000).due,false);
});
test('external monitor freshness and disabled schedules produce explicit alerts',()=>{
 const runs={workflow_runs:[{event:'schedule',run_attempt:1,status:'completed',conclusion:'success',updated_at:new Date(now).toISOString()}]};
 assert.deepEqual(externalIssues({state:'active'},runs,now),[]);
 assert(externalIssues({state:'disabled_inactivity'},runs,now).length);
 assert(externalIssues({state:'active'},runs,now+2*3600000).length);
 assert(externalIssues({state:'active'},{workflow_runs:[{...runs.workflow_runs[0],conclusion:'failure'}]},now).length);
});
test('manual success cannot conceal an overdue or failed automatic schedule',()=>{
 const manual={event:'workflow_dispatch',run_attempt:1,status:'completed',conclusion:'success',updated_at:new Date(now).toISOString()};
 const scheduled={...manual,event:'schedule',updated_at:new Date(now-2*3600000).toISOString()};
 assert.deepEqual(externalIssues({state:'active'},{workflow_runs:[manual,scheduled]},now),['Independent external monitoring has no recent scheduled completion (90 minutes)']);
 const failed={...manual,event:'schedule',conclusion:'failure'};
 assert.deepEqual(externalIssues({state:'active'},{workflow_runs:[manual,failed]},now),['Independent scheduled monitoring failed; inspect GitHub Actions']);
 const drill={...manual,event:'schedule',display_title:'Synthetic alert drill (not an outage)'};
 assert(externalIssues({state:'active'},{workflow_runs:[drill,scheduled]},now).some(x=>x.includes('scheduled completion')));
});
test('offsite Kuma requires a fresh native heartbeat for each configured monitor',()=>{
 const page={publicGroupList:[{monitorList:[{id:1,name:'Utilibre · Portal'}]}]};
 const targets=[{name:'Portal',interval:120}];
 const health={heartbeatList:{1:[{time:'2026-10-11 11:58:00.000',status:1}]}};
 assert.deepEqual(offsiteKumaIssues(page,health,targets,now),[]);
 assert.match(offsiteKumaIssues(page,health,targets,now+600000)[0],/missing or stale/);
 assert.match(offsiteKumaIssues(page,health,[{name:'Search',interval:120}],now)[0],/missing or stale/);
 health.heartbeatList[1][0].status=0;
 assert.match(offsiteKumaIssues(page,health,targets,now)[0],/external monitoring failed/);
});
test('queue deduplicates findings and preserves first seen/deadlines across repeated scans',()=>{
 const f={id:'CVE-test',package:'x',installed:'1',severity:'HIGH',fixed:null};
 const report={status:'checked',images:[{id:'image',findings:[f,f]}]};
 const one=findingsQueue(report,undefined,new Date(now).toISOString());assert.equal(one.items.length,1);
 const two=findingsQueue(report,one,new Date(now+86400000).toISOString());assert.equal(two.items[0].firstSeen,one.items[0].firstSeen);assert.equal(two.items[0].reviewBy,one.items[0].reviewBy);
 assert.equal(Date.parse(one.items[0].reviewBy)-now,72*3600000);
});
test('partial scan retires an old finding only when every affected replacement was scanned',()=>{
 const old={key:'old',scope:'runtime-image',artifact:'old-image',containers:['app-a','app-b']};
 const report={status:'incomplete',images:[{id:'new-image',status:'checked',containers:['app-a','app-b']},{id:'unrelated',status:'failed',containers:['app-c']}]};
 assert.equal(recheckedTarget(old,report),true);
 assert.deepEqual(retainUnrechecked({items:[]},report,{items:[old]}),[]);
 for(const images of [[],[{id:'new-image',status:'checked',containers:['app-a']}],[{id:'new-image',status:'incomplete',containers:['app-a','app-b']}],[{id:'old-image',status:'failed',containers:['app-a','app-b']}]]){
  assert.equal(recheckedTarget(old,{images}),false);
  assert.equal(retainUnrechecked({items:[]},{images},{items:[old]})[0].status,'not-rechecked');
 }
});
test('host/source partial-scan reconciliation requires a checked matching scope and name',()=>{
 const source={scope:'tracked-build-input',targetName:'app/package-lock.json'};
 assert(recheckedTarget(source,{sources:[{name:source.targetName,scope:source.scope,status:'checked'}]}));
 assert(!recheckedTarget(source,{sources:[{name:source.targetName,scope:'mounted-runtime-code',status:'checked'}]}));
 assert(!recheckedTarget(source,{sources:[]}));
 assert(recheckedTarget({scope:'host-os'},{host:{status:'checked'}}));
 assert(!recheckedTarget({scope:'host-os'},{host:{status:'failed'}}));
});
test('review decisions require an exact key, evidence and bounded expiry',()=>{
 const good={key:'a'.repeat(64),status:'not-affected',reason:'Synthetic unit-test evidence only; never a live decision.',expiresAt:new Date(now+86400000).toISOString()};
 assert.equal(validateDecision(good,now).status,'not-affected');
 for(const changes of [{key:'*'},{status:'ignore'},{reason:'fine'},{expiresAt:new Date(now+31*86400000).toISOString()}])assert.throws(()=>validateDecision({...good,...changes},now));
 assert.equal(applyDecisions([{key:good.key,status:'needs-review'}],[validateDecision(good,now)],now)[0].status,'not-affected');
 assert.equal(applyDecisions([{key:good.key,status:'needs-review'}],[good],now)[0].status,'needs-review');
 assert.equal(applyDecisions([{key:good.key,status:'needs-review'}],[good],now+2*86400000)[0].status,'needs-review');
});
test('failed target rescans retain not-rechecked despite a matching unexpired decision',()=>{
 const source={name:'synthetic/Cargo.lock',scope:'upstream-release-source-lock',sha256:'a'.repeat(64),status:'checked',findings:[{id:'CVE-test',package:'x',installed:'1',severity:'HIGH'}]};
 const previous=findingsQueue({status:'checked',sources:[source]},undefined,new Date(now).toISOString());
 const failed={status:'incomplete',sources:[{name:source.name,scope:source.scope,status:'failed'}]};
 for(const status of ['mitigated','not-affected','confirmed']){
  const decision=validateDecision({key:previous.items[0].key,status,reason:'Synthetic prior review; current runtime cannot be verified.',expiresAt:new Date(now+86400000).toISOString()},now);
  const reviewed={items:applyDecisions(previous.items,[decision],now)};
  assert.equal(reviewed.items[0].status,status);
  const retained=retainUnrechecked(findingsQueue(failed,reviewed,new Date(now+1000).toISOString()),failed,reviewed);
  const result=applyDecisions(retained,[decision],now+1000);
  assert.deepEqual(result,retained);
  assert.equal(result[0].status,'not-rechecked');
  assert.equal(queueCounts(result).HIGH.notRechecked,1);
  assert.equal(queueCounts(result).HIGH.mitigated,0);
  // A later successful exact-target scan may apply the still-current review.
  const current=findingsQueue({status:'checked',sources:[source]},{items:result},new Date(now+2000).toISOString());
  assert.equal(applyDecisions(current.items,[decision],now+2000)[0].status,status);
 }
});
test('queue counts distinguish raw occurrences, unique advisories and review states',()=>{
 const result=queueCounts([
  {id:'CVE-A',severity:'CRITICAL',status:'mitigated'},
  {id:'CVE-A',severity:'CRITICAL',status:'needs-review'},
  {id:'CVE-B',severity:'CRITICAL',status:'not-affected'},
  {id:'CVE-C',severity:'HIGH',status:'confirmed'},
  {id:'CVE-D',severity:'HIGH',status:'not-rechecked'},
 ]);
 assert.equal(result.packageTargetRecords,5);assert.equal(result.uniqueAdvisoryIds,4);
 assert.deepEqual(result.CRITICAL,{raw:3,uniqueAdvisoryIds:2,needsReview:1,confirmed:0,mitigated:1,notAffected:1,notRechecked:0});
 assert.equal(result.HIGH.raw,2);assert.equal(result.HIGH.needsReview,0);
 assert.equal(result.HIGH.confirmed,1);assert.equal(result.HIGH.notRechecked,1);
});
test('runtime rebuild changes the review key without resetting an unchanged finding deadline',()=>{
 const f={id:'CVE-test',package:'x',installed:'1',severity:'HIGH'};
 const report={status:'checked',images:[{id:'image-before',containers:['utilibre-synthetic'],findings:[f]}]};
 const before=findingsQueue(report,undefined,new Date(now).toISOString());
 const after=findingsQueue({...report,images:[{...report.images[0],id:'image-after'}]},before,new Date(now+86400000).toISOString());
 assert.notEqual(before.items[0].key,after.items[0].key);
 assert.equal(before.items[0].reviewBy,after.items[0].reviewBy);
 assert.equal(after.items[0].status,'needs-review');
});
test('changed source-manifest hash reopens review and preserves unchanged package deadline',()=>{
 const f={id:'CVE-test',package:'x',installed:'1',severity:'HIGH'};
 const report={status:'checked',sources:[{name:'synthetic/package-lock.json',sha256:'a'.repeat(64),findings:[f]}]};
 const before=findingsQueue(report,undefined,new Date(now).toISOString());
 const after=findingsQueue({...report,sources:[{...report.sources[0],sha256:'b'.repeat(64)}]},before,new Date(now+86400000).toISOString());
 assert.notEqual(before.items[0].key,after.items[0].key);
 assert.equal(before.items[0].reviewBy,after.items[0].reviewBy);
});
test('registry fallback cannot silently scan another image or registry',()=>{
 const id='sha256:ab9b4e8cc4ab3f8d1198d2db6aeea66bafea1963b3f2843589e0d163f97d9849';
 const item={id,references:['ghcr.io/goauthentik/server:2026.8.3']};
 assert.equal(registryFallback(item),'ghcr.io/goauthentik/server@'+id);
 assert.equal(registryFallback(item,false),null);
 assert.deepEqual(scanOptions(['--offline'],{TRIVY_CACHE_DIR:'/cache',TMPDIR:'/work'}),{refreshDatabase:false,cache:'/cache',scratchRoot:'/work'});
 assert.throws(()=>scanOptions(['--offlne']),/Usage/);
 assert.equal(registryFallback({...item,id:'sha256:'+'0'.repeat(64)}),null);
 assert.equal(registryFallback({...item,references:['evil.invalid/server:2026.8.3']}),null);
 const rss='sha256:967194b8f73a1251b2a566f91b457bc872c1bbaf343827a455ade760b9693bf6';
 assert.equal(registryFallback({id:rss,references:['ghcr.io/diygod/rsshub:2026-10-11@'+rss]}),'ghcr.io/diygod/rsshub@'+rss);
 assert.equal(registryFallback({id:rss,references:['ghcr.io/diygod/rsshub:latest']}),null);
});
test('expired exceptions alert again; an incomplete queue never clears alerts',()=>{
 const scan={date:new Date(now).toISOString()};
 const key='a'.repeat(64),status='mitigated';
 const queue={scanDate:scan.date,status:'current',items:[{key,severity:'HIGH',status,
  decision:{key,status,reviewedAt:scan.date,expiresAt:new Date(now+60000).toISOString()},reviewBy:new Date(now+86400000).toISOString()}]};
 assert.deepEqual(queueIssues(queue,scan,now),[]);
 assert(queueIssues(queue,scan,now+120000).length);
 assert(queueIssues({...queue,status:'incomplete'},scan,now).length);
});
test('incomplete coverage does not conceal known pending vulnerabilities',()=>{
 const date=new Date(now).toISOString(),scan={completedAt:date};
 const queue={scanDate:date,status:'incomplete',items:[{status:'needs-review',severity:'HIGH',reviewBy:new Date(now+60000).toISOString()}]};
 const issues=queueIssues(queue,scan,now);
 assert(issues.some(x=>x.includes('incomplete')));
 assert(issues.some(x=>x.includes('0 critical / 1 high')));
});
test('public checks require successful HTTP and expected content',()=>{
 assert.equal(validResponse({status:503},'BentoPDF',/BentoPDF/),false);
 assert.equal(validResponse({status:200},'Just a moment',/BentoPDF/),false);
 assert.equal(validResponse({status:200},'BentoPDF',/BentoPDF/),true);
 assert(targets.every(([,url])=>new URL(url).protocol==='https:'));
});
test('native identity redirect passes without following it or fetching other origins',async()=>{
 const result=await probe(['identity','https://auth.utilibre.org/',/authentik/],async()=>new Response(null,{status:302,headers:{location:'/flows/-/default/authentication/?next=/'}}));
 assert.equal(result.status,'passed');
});
test('external probe refuses unexpected redirect and bounds response data',async()=>{
 for(const request of [async()=>new Response(null,{status:302,headers:{location:'https://evil.invalid/'}}),async()=>new Response('x'.repeat(1024**2+1),{status:200})])assert.equal((await probe(['identity','https://auth.utilibre.org/',/x/],request)).status,'failed');
});

test('Go artifact dependencies remain available when the advisory snapshot has no finding',()=>{
 const result=summarize({Results:[{Type:'gobinary',Target:'bin/app',Packages:[{Name:'z',Version:'v2'},{Name:'a',Version:'v1'}]},{Type:'gomod',Target:'go.mod',Packages:[{Name:'source-only',Version:'v1'}]}]});
 assert.deepEqual(result.goModules,[{target:'bin/app',packages:[{name:'a',version:'v1'},{name:'z',version:'v2'}]}]);
 assert.equal(result.findings.length,0);assert.equal(result.packages,3);
 assert.equal(summarize({Results:[{Type:'gobinary',Target:'broken',Packages:[{}]}]}).goModules[0].packages.length,0);
});

test('PrivateBin update monitoring catches missed runs and holds without daily mail churn',()=>{
 const ok={mode:'--apply',status:'up-to-date',completedAt:new Date(now).toISOString()};
 assert.deepEqual(privatebinUpdateIssues(ok,now),[]);
 assert.equal(privatebinUpdateIssues({...ok,status:'review-required'},now).length,1);
 assert.equal(privatebinUpdateIssues({...ok,mode:'--stage'},now).length,1);
 assert(privatebinUpdateIssues(ok,now+15*3600000).some(x=>x.includes('stale')));
 assert(privatebinUpdateIssues({...ok,completedAt:'invalid'},now).length);
 assert(privatebinUpdateIssues({...ok,status:'failed'},now).length);
});

test('review context distinguishes repeated targets, replacements and newly observed IDs',async()=>{
 const {queueBreakdown,queueContext}=await import('./report-health.mjs');
 const item={id:'A',package:'tool',installed:'1',severity:'CRITICAL'};
 const image=(id,name,findings)=>({id,containers:[name],findings,status:'checked'});
 const at=n=>new Date(now+n).toISOString();
 const previous=findingsQueue({status:'checked',completedAt:at(0),images:[
  image('one','public',[item]),image('two','private',[item]),image('retired','retired',[{...item,id:'C'}]),
 ]},undefined,at(0));
 const report={status:'checked',completedAt:at(1000),images:[
  image('one','public',[item]),image('two-new','private',[item]),
  image('three','other',[item,{...item,id:'B'},{...item,id:'C'}]),image('four','another',[{...item,id:'B'}]),
 ]};
 const queue=findingsQueue(report,previous,at(2000));
 const result=queueBreakdown(queue,now);
 assert.deepEqual(result.counts,{firstSeen:4,repeat:1,replacement:1,expired:0,unverified:0,unknown:0,confirmed:0});
 assert.equal(result.firstSeenIds,1);
 assert.equal(result.distinctIds,3);
 assert.equal(result.multipleTargets,2);
 assert.equal(result.criticalIds,3);
 assert.equal(queue.items[1].reviewBy,previous.items[1].reviewBy);
 const replay=findingsQueue(report,queue,at(3000));
 assert.deepEqual(queueBreakdown(replay,now),result);
 assert(!queueContext(queue,now).join(' ').includes('private'));
 assert.equal(queueBreakdown(findingsQueue(report,{...previous,status:'incomplete'})).counts.unknown,4);
 const initial=findingsQueue(report);
 assert.equal(queueBreakdown(initial).counts.unknown,6);
 assert.match(queueContext(initial).join(' '),/lack comparison data/);
 assert(!queueContext(initial).join(' ').includes('0 records and 0 advisory IDs are new'));
});

test('expired reviews never suppress findings and do not reset deadlines',async()=>{
 const {reviewedItems}=await import('./build-queue.mjs');
 const {queueBreakdown,queueContext}=await import('./report-health.mjs');
 const at=n=>new Date(now+n).toISOString();
 const item={key:'a'.repeat(64),id:'ADV',package:'x',severity:'HIGH',status:'needs-review',reviewBy:at(-5),observation:'repeat'};
 const review={key:item.key,status:'mitigated',reason:'Operator-private review reason',reviewedAt:at(-2000),expiresAt:at(0)};
 const accepted={...review,expiresAt:at(1000)};
 const rows=reviewedItems([item],[review],now);
 assert.equal(rows[0].status,'needs-review');
 assert.equal(rows[0].reviewBy,item.reviewBy);
 assert(!JSON.stringify(rows).includes('Operator-private'));
 assert.equal(queueBreakdown({items:rows},now).counts.expired,1);
 const queue={status:'current',scanDate:at(0),items:reviewedItems([item],[accepted],now)};
 assert.equal(queueBreakdown(queue,now).expiringWeek,1);
 assert.equal(queueBreakdown(queue,now).pending,0);
 const scan={date:at(0)};
 assert.deepEqual(queueIssues(queue,scan,now),[]);
 const alerts=queueIssues(queue,scan,now+1000);
 assert.equal(queueBreakdown(queue,now+1000).counts.expired,1);
 assert.equal(queueBreakdown(queue,now+1000).expiringWeek,0);
 assert(queueContext(queue,now+1000).length);
 assert.deepEqual(queueIssues(queue,scan,now+1000),alerts);
 assert.equal(alerts.length,2);
 assert.equal(queueBreakdown({items:[{...item,status:'not-rechecked',priorReviewExpiredAt:at(-1)}]},now).counts.unverified,1);
 assert.equal(queueBreakdown({items:[{...item,status:'confirmed'}]},now).counts.confirmed,1);
 assert.equal(queueBreakdown({items:reviewedItems([item],[{...review,key:'b'.repeat(64)}],now)},now).counts.expired,0);
 assert.equal(reviewedItems([item],[{...review,reason:''}],now)[0].priorReviewExpiredAt,undefined);
 assert.deepEqual(queueContext(null),[]);
});

test('expiry forecast includes the seventh day and excludes invalid or unverified approvals',async()=>{
 const {queueBreakdown,queueContext}=await import('./report-health.mjs');
 const row=(delta,status='not-affected')=>{
  const key=(delta+1).toString(16).padStart(64,'0');
  return {key,status,id:'A',decision:{key,status,reviewedAt:new Date(now-1000).toISOString(),expiresAt:new Date(now+delta).toISOString()}};
 };
 const week=7*86400000;
 const queue={status:'incomplete',items:[row(week),row(week+1),row(100),row(300),row(-1),row(200,'not-rechecked'),
  {status:'mitigated',id:'B',decision:{expiresAt:'invalid'}}]};
 const b=queueBreakdown(queue,now);
 assert.deepEqual(b.expiryDaysUTC,{'2026-10-11':2,'2026-10-18':1});
 assert.equal(b.expiringWeek,3);
 assert.equal(b.pending,3);
 assert.equal(b.counts.expired,1);
 assert.equal(b.counts.unverified,1);
 assert.match(queueContext(queue,now).join(' '),/Coverage is incomplete/);
});
