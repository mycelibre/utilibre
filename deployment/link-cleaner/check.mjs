import assert from 'node:assert/strict';
import path from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from '../../portal/node_modules/playwright/index.mjs';
const base=process.argv[2]||'https://cleaner.invalid/apps/link-cleaner/';
const report = process.env.UTILIBRE_TEST_REPORT_DIR;
assert(report && path.isAbsolute(report), 'Set a private test report directory');
const site = process.env.UTILIBRE_LINK_CLEANER_SITE;
if (new URL(base).hostname === 'cleaner.invalid') assert(site && path.isAbsolute(site), 'Set the staged site directory');
await mkdir(report, {recursive:true, mode:0o700});
const b=await chromium.launch();const c=await b.newContext({acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});const requests=[],outside=[],errors=[];
await c.addInitScript(()=>{localStorage.setItem('settings','fictional-other-tool');localStorage.setItem('history','fictional-other-history')});
await c.route('**/*',async r=>{const u=new URL(r.request().url());requests.push(u.href);if(u.origin!==new URL(base).origin){outside.push(u.href);return r.abort()}if(u.hostname==='cleaner.invalid'){const rel=u.pathname.replace(/^\/apps\/link-cleaner\//,'');return r.fulfill({path:path.join(site,rel||'index.html')})}return r.continue()});
const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base);await p.locator('#url-input').fill('https://example.invalid/article?id=42&utm_source=fixture&tag=a%2Bb&tag=b#section\nhttps://example.invalid/private?token=fictional-token&fbclid=fixture#fictional-key\njavascript:alert(1)');
 await p.getByRole('button',{name:'Review cleaned URLs',exact:true}).click();await p.getByText('2 valid · 2 cleaned · 2 parameters removed · 1 invalid',{exact:true}).waitFor();
 await p.getByRole('button',{name:'Copy valid results',exact:true}).click();assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),'https://example.invalid/article?id=42&tag=a%2Bb&tag=b#section\nhttps://example.invalid/private?token=fictional-token#fictional-key');
 let d=p.waitForEvent('download');await p.getByRole('button',{name:'Export audit JSON',exact:true}).click();await(await d).saveAs(report+'/fictional-redacted.json');const audit=await readFile(report+'/fictional-redacted.json','utf8');assert.doesNotMatch(audit,/fictional-token|fictional-key|utm_source=fixture/);assert.equal(JSON.parse(audit).redacted,true);
 // Test the actual downloaded file with a mixed batch. Rejected lines must
 // never reappear via another JSON property, including diagnostic text.
 const rejected = [
   'mailto:PRIVATE-MAIL@example.invalid', 'tel:PRIVATE-NUMBER',
   'file:///home/PRIVATE-FILE', 'custom://PRIVATE-HOST/path',
   'data:text/plain,PRIVATE-DATA', 'javascript:PRIVATE-SCRIPT', 'PRIVATE-TEXT',
 ];
 const good = 'https://user:PRIVATE-PASS@example.invalid/visible?utm_source=PRIVATE-ADS&id=PRIVATE-ID#PRIVATE-HASH';
 await p.locator('#url-input').fill([good, ...rejected].join('\n'));
 await p.getByRole('button', {name:'Review cleaned URLs', exact:true}).click();
 const toggle = p.locator('#redact-export');
 assert(await toggle.isChecked());
 const downloadReport = async () => {
   const download = p.waitForEvent('download');
   const button = p.locator('#export-results');
   await button.focus();
   await button.press('Enter');
   return JSON.parse(await readFile(await (await download).path(), 'utf8'));
 };
 await p.setViewportSize({width:375,height:812});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const safe = await downloadReport();
 assert.equal(safe.redacted, true);
 assert.equal(safe.results.length, rejected.length + 1);
 assert.doesNotMatch(JSON.stringify(safe), /PRIVATE-/i);
 assert.equal(new URL(safe.results[0].cleaned).pathname, '/visible');
 for (const result of safe.results.slice(1)) {
   assert.equal(result.ok, false);
   assert.equal(result.original, '[REDACTED INVALID INPUT]');
 }
 await toggle.uncheck();
 const raw = await downloadReport();
 assert.equal(raw.redacted, false);
 assert.deepEqual(raw.results.map(row => row.original), [good, ...rejected]);
 await toggle.check();
 assert.deepEqual((await downloadReport()).results, safe.results);
 assert(await p.locator('#audit-note-es[lang="es"]').isVisible());
 assert(await p.locator('#audit-note').isVisible());
 // A long removed key must wrap even when the reader doubles the text size.
 await p.setViewportSize({width:320,height:820});
 await p.evaluate(()=>{ document.documentElement.style.fontSize='200%'; });
 await p.locator('#url-input').fill('https://example.invalid/a?utm_' + 'x'.repeat(65) + '=v&keep=2');
 await p.getByRole('button',{name:'Review cleaned URLs',exact:true}).click();
 assert(await p.locator('.removal-list code').isVisible());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'Reflow at 320px with double text');
 await p.evaluate(()=>{ document.documentElement.style.fontSize=''; });
 await p.locator('#custom-remove').fill('campaign_id, affiliate_*');await p.locator('#custom-keep').fill('affiliate_code');d=p.waitForEvent('download');await p.getByRole('button',{name:'Export rule profile',exact:true}).click();await(await d).saveAs(report+'/fictional-rules.json');await p.reload();await p.locator('#import-profile').setInputFiles(report+'/fictional-rules.json');await p.waitForFunction(()=>document.querySelector('#custom-keep').value==='affiliate_code');assert.equal(await p.locator('#custom-remove').inputValue(),'campaign_id, affiliate_*');
 assert.equal(await p.locator('#url-input').inputValue(),'');assert.deepEqual(await p.evaluate(()=>Object.fromEntries(Object.entries(localStorage))),{settings:'fictional-other-tool',history:'fictional-other-history'});
 await p.setViewportSize({width:375,height:812});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.screenshot({path:report+'/mobile.png',fullPage:true});
 assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);await writeFile(report+'/result.json',JSON.stringify({date:new Date().toISOString(),base,knownTrackersRemoved:true,unknownQueryAndFragmentPreserved:true,redactedExport:true,rejectedRowsChecked:rejected.length,rawExportOptIn:true,profileRoundtrip:true,noAppStorage:true,requests,outside,errors},null,2));console.log('PASS native conservative cleaning, clipboard, redacted JSON, profile roundtrip, mobile width, no outside requests or application storage');
}finally{await b.close()}
