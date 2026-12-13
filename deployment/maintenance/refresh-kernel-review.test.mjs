import test from 'node:test';import assert from 'node:assert/strict';
import {overlayKernel} from './refresh-kernel-review.mjs';
const before={status:'checked',completedAt:'2026-11-26T01:00:00Z',database:{updatedAt:'2026-11-25T07:00:00Z'},images:[{id:'same'}],host:{status:'checked'},sources:[{name:'source',scope:'source-lock'}]};
const kernel={name:'host-running-kernel',scope:'host-running-kernel',status:'checked',packages:1,os:{inventory:'present'},scannedAt:'2026-11-26T02:00:00Z',database:before.database};
test('kernel refresh preserves all other observations and their freshness',()=>{
 const after=overlayKernel(before,kernel);assert.equal(after.completedAt,before.completedAt);assert.equal(after.images,before.images);assert.equal(after.host,before.host);assert.equal(after.sources[0],before.sources[0]);assert.equal(after.sources[1],kernel);
 assert.equal(overlayKernel(after,{...kernel,scannedAt:'2026-11-26T03:00:00Z'}).sources.length,2);
});
test('partial, unknown, old or mismatched kernel inventory cannot be published as checked',()=>{
 for(const change of [{status:'failed'},{packages:0},{packages:2},{os:{inventory:'missing'}},{scannedAt:'bad'},{scannedAt:'2026-11-25T00:00:00Z'},{database:{updatedAt:'other'}},{scope:'source-lock'}])assert.throws(()=>overlayKernel(before,{...kernel,...change}));
});
