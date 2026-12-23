import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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
import {parseStatusServices, checkStatusTargets} from '../../../portal/server/status-targets.mjs';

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
