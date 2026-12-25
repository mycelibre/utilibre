import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog } from '../../portal/src/catalog/catalog.ts';
import { guides } from '../../portal/src/catalog/export-guides.ts';
import { checkInventory, reviewed } from '../../portal/scripts/service-policy.ts';
import { reviewedFossProviders } from '../../portal/src/catalog/upstreams.ts';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const ids=JSON.parse(read('deployment/community/delivery-checklist.json')).lastVerifiedPublicServices;
const ops=read('docs/current-operations.md');
test('reviewed provider ownership, probes, lifecycle and export review exceptions',()=>{
  const results=checkInventory(catalog,ids,ops);
  assert.deepEqual(Object.keys(reviewed).sort(),Object.keys(reviewedFossProviders).sort());
  assert.equal(results.find(x=>x.entry==='privatebin').backup,'excluded');
  assert.equal(results.find(x=>x.entry==='omni-compress-image').probe,'omnitools');
});
test('policy gaps, stale references, lifecycle and guidance drift stop checks',()=>{
  for(const mutate of [
    c=>c.push({...c[0],id:'extra'}),c=>c.pop(),c=>c[0].id='changed',c=>c[0].operationalStatus='unavailable',
    c=>c[0].filesUploaded=!c[0].filesUploaded,c=>c.find(x=>x.id==='freshrss').installedVersion='2.0.0',
    (_,g)=>delete g[0].copy.es,(_,g,p)=>p.vert[0]=undefined
  ]){
    const [copy,g,p]=structuredClone([catalog,guides,reviewed]);mutate(copy,g,p);
    assert.throws(()=>checkInventory(copy,ids,ops,g,p));
  }
  assert.throws(()=>checkInventory(catalog,ids.slice(1),ops));
  assert.throws(()=>checkInventory(catalog,ids,'122 entries'));
});
test('patch suffixes have meaning in both directions, presentation notes do not',async()=>{
  const {needsReview}=await import('../../portal/src/catalog/export-guides.ts');
  assert.equal(needsReview('6.0.0','6.0.0-p1'),true);
  assert.equal(needsReview('4.11.1-p6','4.11.1'),true);
  assert.equal(needsReview('2.18.2','2.18.2 · operator note'),false);
  assert.equal(needsReview('2.18.2',undefined),true);
});
