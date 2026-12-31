import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { reviewedServices } from '../../../portal/src/catalog/catalog.ts';

const root = new URL('../../../', import.meta.url);
const compose = readFileSync(new URL('compose.yaml', root), 'utf8');
const inventory = JSON.parse(readFileSync(new URL('deployment/community/delivery-checklist.json', root), 'utf8'));
const statusBlock = compose.match(/      STATUS_SERVICES: >-\n([\s\S]+?)\n    volumes:/)?.[1];

test('every enabled service has its intended portal readiness target', () => {
  assert.ok(statusBlock, 'Keep the status target list explicitly reviewable');
  const entries = statusBlock.split(',').map(entry => entry.trim());
  const ids = entries.map(entry => entry.split('=')[0]);
  assert.equal(ids.length, new Set(ids).size, 'No duplicate status targets');
  assert.deepEqual(ids.toSorted(), inventory.lastVerifiedPublicServices.toSorted());
  for (const entry of entries) {
    assert.match(entry, /^[a-z0-9-]+=(?:http:\/\/(?:\$\{PRIVATE_BIND_IP\}|searxng|redlib):[^\s]+|https:\/\/[a-z0-9-]+\.utilibre\.org\/[^\s]*)$/);
  }
  // This observation reads Kuma's private TCP monitor, not UDP voice readiness.
  assert.equal(entries.find(entry => entry.startsWith('mumble=')),
    'mumble=http://${PRIVATE_BIND_IP}:3125/api/status-page/heartbeat/utilibre');
});

import {execFileSync} from 'node:child_process';
import {parseStatusServices, checkStatusTargets, redlibBrowsingStatus} from '../../../portal/server/status-targets.mjs';

function rendered(enabled) {
  const output = execFileSync('docker', ['compose','--env-file','/dev/null','-f','compose.yaml','config','--no-env-resolution','--format','json'], {
    cwd: root, encoding:'utf8', stdio:['ignore','pipe','pipe'],
    env: {PATH:process.env.PATH,HOME:process.env.HOME,DOCKER_HOST:'unix:///disabled.sock',
      PRIVATE_BIND_IP:'192.0.2.1', PUBLIC_SEARCH_URL:'https://example.invalid/', SEARXNG_SECRET:'fictional',
      ANUBIS_PUBLIC_HOST:'example.invalid', ...(enabled ? {ENABLED_SERVICES:enabled.join(',')} : {})},
  });
  return JSON.parse(output).services.portal.environment;
}
const expected = inventory.lastVerifiedPublicServices.toSorted();
test('source catalogue and default port bindings agree with each approved readiness destination',()=>{
  const bind='192.0.2.1';
  const defaults=statusBlock.replaceAll('$'+'{PRIVATE_BIND_IP}',bind)
    .replace(/\$\{(?:FRESHRSS|PRIVATEBIN)_PORT:-(\d+)\}/g,'$1');
  const actual=parseStatusServices(defaults,bind);
  assert.deepEqual(actual.map(t=>t.id).sort(),expected);
  const providers=reviewedServices.filter(s=>expected.includes(s.id));
  assert.deepEqual(providers.map(s=>s.id).sort(),expected);
  for(const entry of providers){
    if(inventory.disabledPortalProbes.includes(entry.id))continue;
    assert.ok(['operational','degraded'].includes(entry.operationalStatus),entry.id);
    assert.ok(entry.configUrlKey,entry.id);
  }
  assert.equal(parseStatusServices(defaults.replace(':3106/i/',':3108/i/'),bind)
    .some(t=>t.id==='freshrss'),false);
});

test('portal runtime has a system lookup slot for each concurrent status probe', async () => {
  const env = rendered(expected);
  const targets = parseStatusServices(env.STATUS_SERVICES, env.PRIVATE_BIND_IP);
  let running = 0, peak = 0;
  await checkStatusTargets(targets, async ({ id }) => {
    peak = Math.max(peak, ++running);
    await Promise.resolve();
    running--;
    return { id, status: 'operational' };
  });
  assert.equal(peak, 6);
  // libuv schedules getaddrinfo on at most half the pool (rounded up).
  assert.equal(env.UV_THREADPOOL_SIZE, String(2 * peak));
});

test('actual rendered Compose probes survive approval and runtime selection', async () => {
  for (const enabled of [expected, expected.slice(1), undefined]) {
    const env=rendered(enabled);
    const targets=parseStatusServices(env.STATUS_SERVICES,env.PRIVATE_BIND_IP);
    assert.equal(targets.length,expected.length);
    assert.deepEqual(targets.map(x=>x.id).sort(),expected);
    const active=new Set(env.ENABLED_SERVICES.split(','));
    const observed=await checkStatusTargets(targets.filter(x=>active.has(x.id)),async ({id})=>({id,status:'operational'}));
    assert.deepEqual(observed.map(x=>x.id).sort(),enabled??['freshrss','privatebin','redlib','searxng']);
  }
});
test('rejects duplicate identities, substitution, path changes and absent observations', async()=>{
  const entry='wikimore=https://wikimore.utilibre.org/healthz';
  for(const sample of [entry+','+entry,entry+'?a=1',entry+'/..',entry.replace('wikimore=','other='),'other=http://searxng:8080/healthz']){
    assert.equal(parseStatusServices(sample,'192.0.2.1').length,0);
  }
  let aborted=0;
  const result=await checkStatusTargets(expected.map(id=>({id})),({id},signal)=>{
    if(id===expected[0])throw Error('single probe failure');
    if(id===expected[1])return {id,status:'operational'};
    return new Promise(resolve=>signal.addEventListener('abort',()=>{aborted++;resolve({id,status:'operational'});},{once:true}));
  },30);
  assert.equal(aborted,6);
  assert.equal(result.filter(x=>x.status==='unknown').length,expected.length-1);
  assert.equal(result[1].status,'operational');
});

import {portalProbeIssues, externalIssues, alertState, recordDelivery} from '../../maintenance/report-health.mjs';

test('approved subsets, runtime switches and dated observations are independent',()=>{
  const now=Date.parse('2026-12-25T10:00:00Z');
  const at=(age=0)=>new Date(now-age).toISOString();
  const observations=expected.map(id=>({id,status:'operational',checkedAt:at()}));
  function check(services,disabled=[],active=expected,checkedAt=at()){
    return portalProbeIssues({services,checkedAt},{...inventory,disabledPortalProbes:disabled},active,now);
  }
  assert.deepEqual(check(observations),[]);
  assert.match(check(observations,[],[...expected,'unapproved']).join(),/enablement mismatch/);
  assert.deepEqual(check(observations.slice(1),[expected[0]],expected.slice(1)),[]);
  assert.match(check(observations.slice(1),[],expected.slice(1)).join(),/enablement mismatch.*unknown/);
  assert.match(check(observations,[expected[0]]).join(),/enablement mismatch.*unexpected/);
  assert.match(check(observations,['bogus']).join(),/inventory invalid/);
  assert.match(check([...observations,observations[0]]).join(),/unknown/);
  assert.match(check(observations,[],expected,at(120001)).join(),/stale/);
  const replace=(id,change)=>check(observations.map(row=>row.id===id?{...row,...change}:row));
  for(const [id,age] of [['redlib',36*3600000],['mumble',600000],['priviblur',900000],['searxng',120000]]){
    assert.deepEqual(replace(id,{checkedAt:at(age)}),[]);
    for(const checkedAt of [undefined,at(age+1),at(-1),'invalid'])
      assert.deepEqual(replace(id,{checkedAt}),['Catalogue endpoint monitoring unknown: '+id]);
  }
  for(const [status,label] of [['maintenance','maintenance'],['degraded','degraded'],['unavailable','check failed'],['invalid','monitoring unknown']])
    assert.deepEqual(replace('mumble',{status}),['Catalogue endpoint '+label+': mumble']);
});

test('status workers keep mismatched identities unknown',async()=>{
  const results=await checkStatusTargets([{id:'one'},{id:'two'}],async()=>({id:'two',status:'operational'}));
  assert.deepEqual(results,[{id:'one',status:'unknown'},{id:'two',status:'operational'}]);
});

test('Redlib status requires a real UTC sample and an available reference clock',()=>{
  const sample=checkedAt=>({status:'operational',checkedAt});
  const now=Date.parse('2026-03-02T00:00:00Z');
  for(const stamp of ['2026-03-02T00:00:00Z','2026-03-02T00:00:00.000Z']){
    assert.equal(redlibBrowsingStatus(sample(stamp),now),'operational');
    assert.equal(redlibBrowsingStatus(sample(stamp),NaN),'unknown');
  }
  for(const stamp of ['2026-02-30T00:00:00Z','2026-03-02','2026-03-02T00:00:00.001Z',null])
    assert.equal(redlibBrowsingStatus(sample(stamp),now),'unknown');
});

test('delayed schedules stay independently alertable through cooldown, failed delivery and recovery',()=>{
  const zero=Date.parse('2026-12-25T10:00:00Z');
  const at=m=>zero+m*60000;
  const run=(m,event='schedule')=>({updated_at:new Date(at(m)).toISOString(),status:'completed',event,run_attempt:1,conclusion:'success'});
  const observe=(m,schedule)=>externalIssues({state:'active'},{workflow_runs:[
    run(schedule),run(m,'workflow_dispatch'),{...run(m),display_title:'Alert drill'}]},at(m));
  assert.deepEqual(observe(90,0),[]);
  assert.equal(observe(91,0).length,1);
  assert.equal(observe(92,93).length,1);
  let state={lastMailAt:at(60)};
  const sent=[];
  function step(m,schedule,blocked=false){
    const sample=alertState(state,observe(m,schedule),at(m));
    state=recordDelivery(state,sample,(open,closed)=>{
      if(blocked)throw Error('test relay offline');
      sent.push([m,open.length,closed.length]);
    },at(m));
  }
  step(91,0); step(96,0);
  assert.deepEqual(sent,[]);
  assert.throws(()=>step(120,0,true),/offline/);
  step(125,0); step(130,0); step(180,175); step(185,180);
  assert.deepEqual(sent,[[125,1,0],[185,0,1]]);
});

test('independent Kuma inventory covers the active providers once, apart from explicit non-catalogue checks', () => {
  const inventoryFile = name => JSON.parse(readFileSync(new URL('../external-kuma/' + name, import.meta.url), 'utf8'));
  const {targets, enabledServiceCount} = inventoryFile('targets.json');
  const releases = inventoryFile('release-targets.json').targets;
  const active = expected.filter(id => !inventory.disabledPortalProbes.includes(id));
  const extra = ['portal-health', 'portal-page', ...releases.map(t=>t.id).filter(id=>!active.includes(id))].sort();
  function matches(rows) {
    return enabledServiceCount === active.length &&
      releases.every(r=>rows.some(t=>t.id===r.id && t.url===r.url && t.interval===r.interval)) &&
      ['id','name'].every(key => new Set(rows.map(t=>t[key])).size === rows.length) &&
      JSON.stringify(rows.flatMap(t=>t.services).sort()) === JSON.stringify(active) &&
      JSON.stringify(rows.filter(t=>!t.services.length).map(t=>t.id).sort()) === JSON.stringify(extra);
  }
  assert.ok(matches(targets));
  const substituted = structuredClone(targets);
  const target = substituted.find(t=>t.services.length);
  target.services[0] = 'unreviewed';
  assert.ok(!matches(substituted));
  assert.ok(!matches(targets.filter(t=>t.id!==target.id)));
  assert.ok(!matches([...targets, target]));
  const stale = structuredClone(targets);
  stale.find(t=>t.id===releases[0].id).url = 'https://example.invalid/';
  assert.ok(!matches(stale));
});
