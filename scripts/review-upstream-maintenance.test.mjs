import {test} from 'node:test';
import assert from 'node:assert/strict';
import {repository,reviewedRef,recentAdvisories,mergeAdvisoryPages,partitionReviewed,runtimeEvidenceFormat,releaseComparison,selectStableRelease,parseRuntimeVersion} from './review-upstream-maintenance.mjs';
import {creativeProviders} from '../portal/src/catalog/creative-providers.ts';
test('runtime advisory evidence requests no environment, credentials or mount data',()=>{
 assert.deepEqual([...runtimeEvidenceFormat.matchAll(/\{\{json ([^}]+)\}\}/g)].map(m=>m[1]),['.Name','.Image','.State.Running']);
});
test('host release line ignores newer majors, prereleases and unordered provider data',()=>{
 const rows=['v26.1.0','v24.9.1','v24.22.3','v24.23.0-rc1','v24.14.0'].map(tag_name=>({tag_name}));
 assert.equal(selectStableRelease(rows,'24.').tag_name,'v24.22.3');
 assert.equal(selectStableRelease([{tag_name:'v3.13.18'},{tag_name:'v3.15.1'}],'3.13.').tag_name,'v3.13.18');
 assert.equal(selectStableRelease(rows,'23.'),undefined);
 assert.throws(()=>selectStableRelease(rows,'24.*'));
 assert.equal(selectStableRelease([{tag_name:'v24.30.0',draft:true},...rows],'24.').tag_name,'v24.22.3');
});
test('runtime reports inspect executable versions without accepting arbitrary output',()=>{
 for(const [output,expected] of [['gh version 2.103.3+utilibre1 (2026-11-12)','2.103.3'],['v24.22.3\n','24.22.3'],['Python 3.13.18','3.13.18'],['restic 0.19.1+utilibre1 compiled with go1.27.3','0.19.1'],['Version: 0.76.2\nDB information','0.76.2']])assert.equal(parseRuntimeVersion(output),expected);
 for(const output of ['error 3.13.18','v24.22.3rc1',''])assert.throws(()=>parseRuntimeVersion(output));
});
test('review source URLs without accepting credentials or query injection',()=>{
 assert.equal(repository('https://github.com/gristlabs/grist-core').clone,'https://github.com/gristlabs/grist-core.git');
 for(const u of ['http://github.com/a/b','https://x:y@github.com/a/b','https://github.com/a/b?x=y','https://github.com/a/b/extra'])assert.throws(()=>repository(u));
});
test('pinned source refs cover GitHub, GitLab and Forgejo',()=>{
 for(const u of ['https://github.com/a/b/tree/abcd','https://gitlab.com/a/b/-/tree/abcd','https://codeberg.org/a/b/src/commit/abcd'])assert.equal(reviewedRef(u),'abcd');
});
test('advisory review excludes older and withdrawn notices, not unknown security coverage',()=>{
 const rows=[{ghsa_id:'old',published_at:'2026-10-01'},{ghsa_id:'new',published_at:'2026-10-12',severity:'high'},{ghsa_id:'withdrawn',published_at:'2026-10-12',withdrawn_at:'2026-10-13'}];
 assert.deepEqual(recentAdvisories(rows,'2026-10-11').map(a=>a.id),['new']);
});
test('cursor pages retain later advisories and merge overlapping versions by identity',()=>{
 const first={ghsa_id:'first',updated_at:'2026-10-12'};
 const overlap={...first,updated_at:'2026-10-13'};
 const second={ghsa_id:'second',updated_at:'2026-10-09'};
 assert.deepEqual(mergeAdvisoryPages([[first],[overlap,second]]),[overlap,second]);
 assert.deepEqual(mergeAdvisoryPages([[]]),[]);
 assert.throws(()=>mergeAdvisoryPages([first]));
});
test('an older advisory updated after the review remains visible',()=>{
 assert.equal(recentAdvisories([{ghsa_id:'changed',published_at:'2020-01-01',updated_at:'2026-10-12'}],'2026-10-11')[0].id,'changed');
});
test('all-history baseline retains old advisories until an explicit runtime-bound review',()=>{
 const history=recentAdvisories([{ghsa_id:'old',published_at:'2020-01-01',updated_at:'2020-01-02'}],'1970-01-01');
 assert.equal(partitionReviewed(history,null,[]).needsReview[0].id,'old');
});
test('reviewed advisory reopens on changed runtime, advisory revision or range',()=>{
 const advisory={id:'GHSA-test',updated:'2026-10-05',affected:[{range:'<2.18.0'}]};
 const review={version:'2.18.2',containers:{'/test':'exact-image'},advisories:[{...advisory,reason:'Reviewed fixed release'}]};
 const live=[{Name:'/test',Image:'exact-image',State:{Running:true}}];
 assert.equal(partitionReviewed([advisory],review,live).reviewed.length,1);
 for(const changed of [[],[{...live[0],Image:'different'}],[{...live[0],State:{Running:false}}]])assert.equal(partitionReviewed([advisory],review,changed).needsReview.length,1);
 for(const changed of [{...advisory,updated:'2026-10-06'},{...advisory,affected:[{range:'<2.19.0'}]}])assert.equal(partitionReviewed([changed],review,live).needsReview.length,1);
});
test('a new review binding does not transfer unverified dispositions from a previous image',()=>{
 const first={id:'first',updated:'today',affected:[]};
 const second={...first,id:'second'};
 const review={version:'1',containers:{'/app':'old'},advisories:[first,second],
  additionalReviews:[{version:'1',containers:{'/app':'new'},advisories:[first]}]};
 const active=Image=>[{Name:'/app',Image,State:{Running:true}}];
 assert.deepEqual(partitionReviewed([first,second],review,active('new')).needsReview,[second]);
 assert.equal(partitionReviewed([first,second],review,active('old')).reviewed.length,2);
});
test('every deployed creative addition is included by canonical metadata; holds remain excluded',()=>{
 const deployed=Object.entries(creativeProviders).filter(([,p])=>p.reviewStatus==='deployed');
 assert.equal(deployed.length,12);for(const [,p]of deployed){assert(repository(p.sourceUrl));assert.match(reviewedRef(p.reviewedSourceUrl),/^[a-f0-9]{40}$/);}
 assert.equal(creativeProviders.microstudio.reviewStatus,'staged');assert.equal(creativeProviders.graphite.reviewStatus,'deployed');
});
test('host and mounted-code reviews require exact file bytes, not empty container evidence',()=>{
 const a={id:'one',updated:'today',affected:[]};
 const review={version:'2.102.0',containers:{},files:{'/usr/bin/gh':'sha256'},advisories:[a]};
 assert.equal(partitionReviewed([a],{...review,files:{}},[]).needsReview.length,1);
 assert.equal(partitionReviewed([a],review,[],{'/usr/bin/gh':'other'}).needsReview.length,1);
 assert.equal(partitionReviewed([a],review,[],{'/usr/bin/gh':'sha256'}).reviewed.length,1);
});
test('a deployment mitigation is not misreported as a patched application',()=>{
 const a={id:'one',updated:'today',affected:[]};
 const review={containers:{'/test':'image'},advisories:[{...a,disposition:'deployment-mitigated'}]};
 const result=partitionReviewed([a],review,[{Name:'/test',Image:'image',State:{Running:true}}]);
 assert.equal(result.reviewed[0].disposition,'deployment-mitigated');
});

test('release comparison rejects ambiguity and never recommends a downgrade',()=>{
 assert.equal(releaseComparison('2.1.0','v2.1.1'),'newer-release');
 assert.equal(releaseComparison('2.1.1','2.1.1'),'same-version');
 assert.equal(releaseComparison('2.9.0','2.18.0'),'newer-release');
 assert.equal(releaseComparison('1.1.0','v0.3.0'),'catalogue-ahead');
 assert.equal(releaseComparison('2.8.8-p4 · local runtimes','v2.8.11'),'newer-release');
 assert.equal(releaseComparison('2026.8.3-python-security-20261011','version/2026.8.5'),'newer-release');
 assert.equal(releaseComparison('1.1.0-p1','v0.3.0'),'catalogue-ahead');
 for(const value of ['main','1.0.0-rc1','abc123','1.0.0-custom'])assert.equal(releaseComparison(value,'1.0.1'),'unverified');
});

test('a copied advisory decision stays tied to the version that supplied its evidence',()=>{
 const row={id:'one',updated:'today',affected:[{range:'<= 2.7.1',patched:'2.8.0'}]};
 const two={...row,id:'two',affected:[{range:'< 2.6.0',patched:'2.6.0'}]};
 const binding={version:'2.7.0',containers:{'/app':'rebuild'},advisories:[
  {...row,basisVersion:'2.8.0',disposition:'not-affected-at-reviewed-version'},two]};
 const runtime=[{Name:'/app',Image:'rebuild',State:{Running:true}}];
 const result=partitionReviewed([row,two],binding,runtime);
 assert.deepEqual(result.needsReview,[row]);
 assert.deepEqual(result.reviewed.map(a=>a.id),['two']);
 for(const basisVersion of ['',null,12,'2.8.0']){
  const decision={...row,basisVersion,disposition:'component-not-deployed'};
  assert.deepEqual(partitionReviewed([row],{...binding,advisories:[decision]},runtime).needsReview,[row]);
 }
 const same={...binding,version:'2.8.0'};
 assert.equal(partitionReviewed([row],same,runtime).reviewed.length,1);
});

test('version-only clearance cannot cover an explicitly affected stable version',()=>{
 const row={id:'one',updated:'today',affected:[{range:'>= 2.4.0, <= 2.7.1',patched:'2.8.0'}]};
 const live=[{Name:'/app',Image:'build',State:{Running:true}}];
 function check(version,range,disposition='not-affected-at-reviewed-version',name='example-server'){
  const advisory={...row,affected:[{...row.affected[0],package:name,range}]};
  const review={version,versionPackage:'example-server',containers:{'/app':'build'},advisories:[{...advisory,disposition}]};
  return partitionReviewed([advisory],review,live).needsReview.length;
 }
 assert.equal(check('2.7.0',row.affected[0].range),1);
 assert.equal(check('2.7.1','<=2.7.1'),1);
 assert.equal(check('2.8.0',row.affected[0].range),0);
 assert.equal(check('2.3.9',row.affected[0].range),0);
 assert.equal(check('26.10.0','< 26.11.0'),1);
 assert.equal(check('26.11.0','< 26.11.0'),0);
 assert.equal(check('2.7.0',row.affected[0].range,'deployment-mitigated'),0);
 assert.equal(check('2.7.0','<=2.7.1','component-not-deployed'),0);
 assert.equal(check('2.7.0','<=2.7.1',undefined,'different-package'),0);
});

test('conflicting duplicate runtime observations cannot qualify an image',()=>{
 const row={id:'one',updated:'today',affected:[]};
 const review={version:'1',containers:{'/app':'build'},advisories:[row]};
 const live={Name:'/app',Image:'build',State:{Running:true}};
 assert.deepEqual(partitionReviewed([row],review,[live,{...live,Image:'other'}]).needsReview,[row]);
});

test('additional reviews inherit the declared application package without rebinding a different image',()=>{
 const advisory={id:'one',updated:'today',affected:[{package:'demo',range:'<= 2.7.1'}]};
 const review={versionPackage:'demo',version:'2.8.0',containers:{'/app':'first'},advisories:[advisory],
  additionalReviews:[{version:'2.7.0',containers:{'/app':'second'},advisories:[advisory]}]};
 const live=Image=>[{Name:'/app',Image,State:{Running:true}}];
 assert.deepEqual(partitionReviewed([advisory],review,live('second')).needsReview,[advisory]);
 assert.equal(partitionReviewed([advisory],review,live('first')).reviewed.length,1);
});
