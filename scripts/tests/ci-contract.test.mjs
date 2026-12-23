import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

function check(workflow){
  const events=workflow.on;
  assert.ok(Object.hasOwn(events,'pull_request'));
  assert.ok(!events.pull_request);
  assert.deepEqual(Object.keys(events.push),['branches']);
  for(const branch of ['main','review/maintenance-*','review/safeguards-*'])assert.ok(events.push.branches.includes(branch));
  assert.deepEqual(workflow.permissions,{contents:'read'});
  for(const job of Object.values(workflow.jobs)){
    assert.equal(job['runs-on'],'ubuntu-24.04');
    assert.ok(!job.permissions&&Number(job['timeout-minutes'])<=35);
    for(const step of job.steps){
      if(step.uses)assert.match(step.uses,/@[a-f0-9]{40}$/);
      if(step.uses?.startsWith('actions/checkout')) assert.equal(step.with['persist-credentials'],'false');
    }
  }
}
test('candidate checks cover shared changes without privileged events or inherited credentials',()=>{
  const workflow=name=>JSON.parse(execFileSync('python3',['-IB','-c',
    'import yaml,json,sys; print(json.dumps(yaml.load(sys.stdin,Loader=yaml.BaseLoader)))'],
    {input:readFileSync('.github/workflows/'+name+'.yml')}));
  const portal=workflow('portal-checks');
  for(const job of [portal,workflow('repo-checks'),workflow('reuse')])check(job);
  assert.ok(portal.on.schedule.length);
  const runs=portal.jobs.portal.steps.map(step=>step.run??'');
  assert.ok(runs.findIndex(x=>x.includes('test:coverage'))>=0);
  assert.ok(runs.findIndex(x=>x.startsWith('npx playwright test'))>runs.findIndex(x=>x.includes('test:coverage')));
  assert.ok(runs.some(x=>x.includes('CROSS_BROWSER=1')));
  portal.on.push.paths=['portal/**'];
  assert.throws(()=>check(portal));
});
