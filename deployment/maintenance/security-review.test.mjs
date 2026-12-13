import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalEvidencePrefix,trackedBuildInput} from './security-review.mjs';

test('historical xnet lock evidence is not a tracked build input',()=>{
 for(const name of ['caddy/go.mod','caddy/go.sum','galene/go.mod','ntfy/go.mod']){
  assert.equal(trackedBuildInput(historicalEvidencePrefix+name),false);
 }
 // A sibling with a similar name is still a normal tracked input.
 assert.equal(trackedBuildInput('deployment/maintenance/security-20261109/xnet-locks-other/go.mod'),true);
});

test('current dependency locks remain tracked build inputs',()=>{
 for(const name of [
  'deployment/maintenance/go-source-updates/caddy-locks/go.mod',
  'deployment/maintenance/go-source-updates/caddy-locks/go.sum',
  'deployment/grist/js-dependencies/yarn.lock',
  'deployment/maintenance/node-runtime-20261207/rallly/pnpm-lock.yaml',
  'deployment/candlr/2.4.0-p1-dependencies/package-lock.json',
  'deployment/maintenance/node-runtime-20261207/bytestash/package-lock.json',
 ]) assert.equal(trackedBuildInput(name),true,name);
 for(const name of ['README.md','docs/work-queue.md','deployment/maintenance/security-review.mjs'])assert.equal(trackedBuildInput(name),false,name);
});
