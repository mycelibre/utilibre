// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Run from the repository root in an isolated, network-disabled namespace.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from '../../portal/node_modules/playwright/index.mjs';
import {createHash} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {createServer,get} from 'node:http';
import fs from 'node:fs';
import {resolve,extname} from 'node:path';
let seen=[],remote=0;
const dir=fs.realpathSync(process.argv[2]);
assert(dir.endsWith('/build')&&fs.existsSync(dir+'/pandoc.wasm'));
// Optional legacy script is a pinned, trusted local build input, never a URL.
const previous=process.argv[3] && fs.readFileSync(process.argv[3]);
// In image mode, keep the old worker fixture but forward asset requests
// to the candidate Nginx listening only inside an isolated container.
const packaged=process.argv[4]==='--packaged';
assert.ok(process.argv.length<=4 || (process.argv.length===5 && packaged),'Invalid fixture mode');
if(packaged)assert.ok(Object.values(networkInterfaces()).flat().every(link=>link.internal),
 'Run in a network namespace with loopback only');
let legacy=false;
const server=createServer((req,res)=>{
 if(req.url==='/upgrade-fixture'){
  res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});
  return res.end('<!doctype html><title>Upgrade fixture</title>');
 }
 if(req.url==='/sw.js'&&legacy){
  res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});
  return res.end(previous);
 }
 if(packaged){
  const path=new URL(req.url,'http://localhost').pathname;
  const upstream=get({host:'127.0.0.1',port:8080,path,timeout:13000},reply=>{
   let bytes=0;
   res.writeHead(reply.statusCode,reply.headers);
   reply.on('data',chunk=>{bytes+=chunk.length;});
   reply.on('end',()=>seen.push({bytes,wasm:path.endsWith('.wasm')}));
   reply.on('error',()=>res.destroy());
   reply.pipe(res);
  });
  upstream.on('timeout',()=>upstream.destroy());
  upstream.on('error',()=>res.destroy());
  return;
 }
 let path=resolve(dir,'.'+new URL(req.url,'http://localhost').pathname);
 if(path!==dir&&!path.startsWith(dir+'/')){res.writeHead(400);return res.end();}
 if(fs.statSync(path,{throwIfNoEntry:false})?.isDirectory())path+='/index.html';
 const file=fs.statSync(path,{throwIfNoEntry:false});
 if(!file?.isFile()||!fs.realpathSync(path).startsWith(dir+'/')){res.writeHead(404);return res.end();}
 const bytes=file.size;
 const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}[extname(path)]||'application/octet-stream';
 res.writeHead(200,{'Content-Length':bytes,'Content-Type':type,'Cache-Control':'public,max-age=600'});
 res.on('finish',()=>seen.push({bytes,wasm:path.endsWith('.wasm')}));
 fs.createReadStream(path).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
if(packaged){
 // Docker's default upstream context drops LICENSE. Check the actual served
 // file as well as the builder's pinned input and the extracted runtime tree.
 const file=fs.readFileSync(dir+'/LICENSE.txt');
 assert.equal(createHash('sha256').update(file).digest('hex'),
  '8486a10c4393cee1c25392769ddd3b2d6c242d6ec7928e1414efff7dfb2f07ef');
 const response=await fetch(origin+'/LICENSE.txt',{redirect:'error',signal:AbortSignal.timeout(5000)});
 assert.equal(response.status,200);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),file);
 seen=[];
}
const browser=await chromium.launch();
try{
for(const upgrade of previous?[false,true]:[false])for(const language of ['en','es']){
 const engines=[];
 const ctx=await browser.newContext({locale:language,acceptDownloads:true});
 ctx.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))remote++});
 const page=await ctx.newPage();
 page.setDefaultTimeout(13000);
 page.on('pageerror',e=>console.log('error',e.name));
 if(upgrade){
  legacy=true;
  await page.goto(origin+'/upgrade-fixture');
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
    const cache=await caches.open('vert-wasm-cache-v3');
    await cache.put('/pandoc.wasm',new Response('stale placeholder'));
    await cache.put('/ffmpeg/ffmpeg-core.wasm',new Response('stale placeholder'));
  });
  assert.equal(await page.evaluate(()=>caches.has('vert-wasm-cache-v3')),true);
  legacy=false;
  await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});
  await page.waitForFunction(async()=>!!navigator.serviceWorker.controller&&
    await caches.has('vert-wasm-cache-v4')&&!(await caches.has('vert-wasm-cache-v3')));
  console.log(language,'upgraded v3 cache');
 }
 const trace=async()=>{
  await page.waitForTimeout(500);
  const sizes=await page.evaluate(()=>[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].reduce((r,e)=>[r[0]+e.transferSize,r[1]+e.decodedBodySize],[0,0]));
  console.log(language,'served',seen.reduce((s,x)=>s+x.bytes,0),seen.filter(x=>x.wasm).map(x=>x.bytes),'remote',remote,'page',sizes);
 };
 const sample=fs.readFileSync('portal/public/examples/fictional-image.jpg');
 const audio=Buffer.alloc(8044);audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);
 audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(1,22);audio.writeUInt32LE(8000,24);
 audio.writeUInt32LE(16000,28);audio.writeUInt16LE(2,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(8000,40);
 for(let i=44;i<audio.length;i+=2)audio.writeInt16LE(Math.round(6000*Math.sin(i*Math.PI*440/8000)),i);
 for(const [name,mimeType,buffer] of [['image.jpg','image/jpeg',sample],['repeat.jpg','image/jpeg',sample],['document.md','text/markdown',Buffer.from('# Fictional example\n\nWorkshop 1234\n')],['sound.wav','audio/wav',audio]]){
  seen=[];
  await page.goto(origin+'/');
  await page.waitForTimeout(1300);
  await trace();
  assert.ok(seen.reduce((s,x)=>s+x.bytes,0)<22000000);
  await page.locator('input[type=file]').first().setInputFiles({name,mimeType,buffer});
  await page.locator('a[href*=convert]').first().click();
  const action=page.locator('button.w-14.h-14');
  await page.waitForTimeout(600);
  assert.equal(await action.count(),2);
  await action.nth(0).click();
  const [download]=await Promise.all([page.waitForEvent('download'),action.nth(1).click()]);
  const output=fs.readFileSync(await download.path());
  console.log('result',download.suggestedFilename().split('.').pop(),output.length);
  await trace();
  assert.equal(remote,0);
  engines.push(...seen.filter(x=>x.wasm&&x.bytes>30000000).map(x=>x.bytes));
  const size=seen.reduce((s,x)=>s+x.bytes,0);
  if(name.endsWith('jpg')){
   assert.ok(size<22000000);
   assert.deepEqual(engines,[]);
   assert.equal(output.subarray(1,4).toString(),'PNG');
   const pixels=await page.evaluate(async ([jpeg,png])=>{
    async function read(b64){
      const image=await createImageBitmap(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))]));
      const canvas=document.createElement('canvas');
      canvas.width=image.width;canvas.height=image.height;
      const c=canvas.getContext('2d');c.drawImage(image,0,0);return [canvas.width,canvas.height,c.getImageData(0,0,canvas.width,canvas.height).data];
    }
    const [w,h,a]=await read(jpeg), [u,v,b]=await read(png);
    let sum=0;
    for(let i=0;i<a.length;i+=37)sum+=Math.abs(a[i]-b[i]);
    return [w,h,u,v,sum*37/a.length];
   },[sample.toString('base64'),output.toString('base64')]);
   assert.deepEqual(pixels.slice(0,4),[1200,800,1200,800]);
   assert.ok(pixels[4]<1);
   console.log('sample MAE',pixels[4]);
  }else if(name.endsWith('md')){
   assert.deepEqual(engines,[52892061]);
   assert.ok(size<76000000);
   execFileSync('python3',['-IB','-c','import sys,io,zipfile; sys.exit(int(b"Workshop 1234" not in zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())).read("word/document.xml")))'],{input:output});
  }else{
   assert.deepEqual(engines,[52892061,32232419]);
   assert.ok(size<55000000);
   assert.ok(await page.evaluate(async data=>{
    const audio=new AudioContext();
    const decoded=await audio.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
    await audio.close();
    return decoded.duration>=0.45&&decoded.duration<1&&decoded.getChannelData(0).some(x=>Math.abs(x)>0.05);
   },output.toString('base64')));
  }
 }
 await ctx.close();
}
}finally{await browser.close();server.close()}
