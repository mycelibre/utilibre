import test from 'node:test';
import assert from 'node:assert/strict';
import {overlapSpecs,validateExportedHeader,verifyOverlap} from './headers-overlap.mjs';
// The identifier below belongs to the synthetic Linux header input.
// REUSE-IgnoreStart
const safe='/* SPDX-License-Identifier: GPL-2.0 WITH Linux-syscall-note */\n'+'/* harmless exported constant */\n'.repeat(4);
// REUSE-IgnoreEnd
test('exported header content gate rejects private members and absent provenance',()=>{
 assert.match(validateExportedHeader(safe,['driver_override']),/^[a-f0-9]{64}$/);
 assert.throws(()=>validateExportedHeader(safe+'\nconst char *driver_override;',['driver_override']));
 assert.throws(()=>validateExportedHeader(safe.replace('Linux-syscall-note','other'),['driver_override']));
 assert.throws(()=>validateExportedHeader(safe,['.*']));
});
test('only eleven individually reviewed immutable upstream patches qualify',()=>{
 assert.equal(Object.keys(overlapSpecs).length,11);
 for(const id of Object.keys(overlapSpecs))assert.throws(()=>verifyOverlap(id,[],[],'unverified patch',()=>safe));
 assert.throws(()=>verifyOverlap('CVE-2026-99999',[],[],'',()=>safe));
});
test('new private fields and inline helper code cannot be mistaken for sanitized UAPI',()=>{
 for(const id of ['CVE-2026-74582','CVE-2025-71202','CVE-2026-64078','CVE-2026-98799','CVE-2026-98800'])for(const tokens of Object.values(overlapSpecs[id].headers)){
  assert.match(validateExportedHeader(safe,tokens),/^[a-f0-9]{64}$/);
  for(const token of tokens)assert.throws(()=>validateExportedHeader(safe+'\n/* '+token+' */',tokens));
 }
});
