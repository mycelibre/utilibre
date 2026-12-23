// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {lazy} from './patch-vert-copy.mjs';

for (const blob of [false,true])test('generated VERT loader coalesces, rejects corruption and retries, blob='+blob,async()=>{
  let calls=0;
  const bytes=new Uint8Array([0,97,115,109,1,0,0,0]);
  const fetch=async (url,options)=>{
    calls++;
    assert.equal(url,'/fixture.wasm');
    assert.equal(options.cache,'no-store');
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    if(calls===1)throw Error('offline');
    if(calls===2)return new Response(null,{status:503});
    return new Response(calls===3?new Uint8Array(8):bytes);
  };
  const loader=runInNewContext(stripTypeScriptTypes('new class { '+lazy('/fixture.wasm',8,blob)+' }()'),{fetch,Blob,URL});
  assert.equal(calls,0);
  for(const reason of [/offline/,/unavailable/,/invalid/]){
    const a=loader.engine();
    assert.equal(loader.engine(),a);
    await assert.rejects(a,reason);
  }
  const [a,b]=await Promise.all([loader.engine(),loader.engine()]);
  assert.equal(a,b);
  assert.equal(await loader.engine(),a);
  if(blob){assert.match(a,/^blob:/);URL.revokeObjectURL(a);}
  else assert.deepEqual(new Uint8Array(a),bytes);
  assert.equal(calls,4);
});
