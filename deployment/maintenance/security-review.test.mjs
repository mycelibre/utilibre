import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {historicalEvidencePrefix,trackedBuildInput} from './security-review.mjs';

test('historical xnet lock evidence is not a tracked build input',()=>{
 for(const name of ['caddy/go.mod','caddy/go.sum','galene/go.mod','ntfy/go.mod']){
  assert.equal(trackedBuildInput(historicalEvidencePrefix+name),false);
 }
 // A sibling with a similar name is still a normal tracked input.
 assert.equal(trackedBuildInput('deployment/maintenance/security-20261109/xnet-locks-other/go.mod'),true);
});

test('the Opengist catalog describes the Compose app image, independently of staged trials',()=>{
 const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
 const pin=read('../community/compose.opengist.yaml').match(/^  opengist:\n(?:    [^\n]+\n)*?    image: (\S+)$/m);
 const entry=read('../../portal/src/catalog/upstreams.ts').match(/^  opengist: .*$/m);
 assert.ok(pin && entry);
 assert.ok(entry[0].includes("'" + pin[1] + "'"));
});

test('Rallly web builds omit the docs CLI and its extract-zip dependency',()=>{
 const dir=new URL('./node-runtime-20261207/rallly/',import.meta.url);
 const read=name=>readFileSync(new URL(name,dir),'utf8');
 const script=read('build-in-container.sh');
 for(const name of ['pnpm-workspace.yaml','pnpm-lock.yaml','package.json','web-package.json']){
  const hash=createHash('sha256').update(read(name)).digest('hex');
  const output=name==='web-package.json'?'apps/web/package.json':name;
  assert.ok(script.includes(hash+'  '+output+'\n'),name);
 }
 assert.match(read('pnpm-workspace.yaml'),/^  - '!apps\/docs'$/m);
 const lock=read('pnpm-lock.yaml');
 assert.match(lock,/^  apps\/web:$/m);
 assert.doesNotMatch(lock,/apps\/docs:|extract-zip|mintlify/);
 assert.match(JSON.parse(read('package.json')).scripts.build,/--filter=@rallly\/web\b/);
});

test('Rallly prepares the login adapter and keeps Prisma consistent with the final image',()=>{
 const dir=new URL('./node-runtime-20261207/rallly/',import.meta.url);
 const read=name=>readFileSync(new URL(name,dir),'utf8');
 const script=read('build-in-container.sh');
 const patch=read('better-auth-1.7.patch');
 assert.ok(script.includes(createHash('sha256').update(patch).digest('hex')));
 for(const [,path] of patch.matchAll(/^\+\+\+ b\/(.*)$/gm)){
  const pins=script.split('\n').filter(line=>line.endsWith('  '+path));
  assert.equal(new Set(pins).size,2,path);
 }
 const pins=JSON.parse(read('package.json')).pnpm.overrides;
 assert.equal(pins['@better-auth/kysely-adapter@1'],pins['better-auth@1']);
 const prisma=pins['prisma@7'];
 assert.equal(pins['@prisma/client@7'],prisma);
 assert.equal(pins['@prisma/adapter-pg@7'],prisma);
 assert.ok(read('Dockerfile').includes('require("prisma/package.json").version,"'+prisma+'"'));
 assert.ok(read('pnpm-lock.yaml').includes('  prisma@'+prisma+':\n'));
 assert.ok(script.includes('tsc --noEmit'));
});

test('Candlr checks the full frontend lock and retains the historical Vite-only recipe',()=>{
 const read=name=>readFileSync(new URL('../candlr/'+name,import.meta.url),'utf8');
 const stage=read('stage-vite.mjs');
 const lock=read('security-package-lock.json');
 const prepare=read('prepare.mjs');
 assert.ok(prepare.includes(createHash('sha256').update(lock).digest('hex')));
 for(const file of ['security-package-lock.json','2.4.0-p1-dependencies/package-lock.json']){
  const graph=JSON.parse(read(file)).packages;
  assert.equal(graph['node_modules/domutils'].version,'4.1.2');
  assert.equal(graph['node_modules/css-select'].version,'7.0.0');
  assert.equal(graph['node_modules/vite'].version,'8.3.7');
 }
 // The 17 December recipe checks this exact lock and must reject newer graphs.
 assert.ok(stage.includes('8ddc3459292e0df0d50eb256e964293bcba4160009067e120ea6d87a1f66505a'));
 assert.ok(!stage.includes(createHash('sha256').update(lock).digest('hex')));
 assert.ok(read('Dockerfile').includes('COPY --from=frontend /src/node_modules /app/frontend/node_modules'));
 assert.match(stage,/const packages = \['node_modules\/vite', 'node_modules\/semver'\]/);
 assert.ok(read('retain-healthcheck.py').includes('built["config"] = expected'));
});

test('reviewed semver pins agree across npm, Yarn and pnpm builds',()=>{
 const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const json=path=>JSON.parse(text(path));
 const yarn=text('grist/js-dependencies/yarn.lock');
 const pins=new Map();
 // Keep the two supported major versions distinct. The Grist lock records
 // both tarballs, including the SHA-512 digests for the other installers.
 for(const block of yarn.split(/\n\n/).filter(b=>b.startsWith('semver@'))){
  const [,version]=block.match(/\n  version "([^"]+)"/);
  const [,digest]=block.match(/\n  integrity (sha512-\S+)/);
  pins.set(version,digest);
 }
 assert.deepEqual([...pins.keys()].sort(),['6.3.2','7.8.6']);
 assert.equal(json('grist/js-dependencies/package.json').dependencies.semver,'7.8.6');
 assert.match(yarn,/^semver@7\.8\.6(?:,|:)/m);
 for(const file of ['bookplate/security-package-lock.json','candlr/security-package-lock.json',
   'chitchatter/package-lock.json','community/wbo/package-lock.json',
   'community/wbo/runtime-2.18.33/package-lock.json']){
  const slots=Object.entries(json(file).packages).filter(([name])=>name.endsWith('/semver'));
  assert.ok(slots.length,file);
  for(const [,slot] of slots){
   assert.ok(pins.has(slot.version),file);
   assert.equal(slot.integrity,pins.get(slot.version),file);
   assert.equal(slot.resolved,'https://registry.npmjs.org/semver/-/semver-'+slot.version+'.tgz',file);
  }
 }
 for(const app of ['resume','rallly']){
  const dir='maintenance/node-runtime-20261207/'+app+'/';
  const lock=text(dir+'pnpm-lock.yaml');
  for(const [version,digest] of pins){
   const selector='semver@'+version[0];
   const override='  '+selector+': '+version+'\n';
   if(app==='rallly')assert.equal(json(dir+'package.json').pnpm.overrides[selector],version);
   else assert.ok(text(dir+'pnpm-workspace.yaml').includes(override));
   assert.ok(lock.includes(override));
   assert.ok(lock.includes('  semver@'+version+':\n    resolution: {integrity: '+digest+'}'));
   assert.ok(lock.includes('  semver@'+version+': {}'));
  }
  const refs=[...lock.matchAll(/^ +semver: (\S+)$/gm)];
  assert.ok(refs.length);
  for(const [,version] of refs)assert.ok(pins.has(version),app+' '+version);
 }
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

test('Vite versions and tarball integrity agree across portal, npm and pnpm releases',()=>{
 const text=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
 const json=file=>JSON.parse(text(file));
 const v8='8.3.7';
 const v7='7.3.8';
 const pins=new Map([
  [v8,'sha512-oxh0dMxrayBr33ScJvvBJ2HBQ2jc1TBrXKR2NyL/MJ9WPuX19mN2DXWUmywKdyw5RFVQBo8hmtb2FMC0LHrnng=='],
  [v7,'sha512-3tTi78MAKhVk9h+YZVXMQ8POmneJuE97QUPAWtJghHzhH7BAyiqQOC2KZh1DWOsu/USB2cRXhznPByaabvYXfw=='],
 ]);
 const portal=json('portal/package.json');
 assert.equal(portal.devDependencies.vite,v8);
 for(const cmd of ['dev','preview'])assert.match(portal.scripts[cmd],/--host 127\.0\.0\.1$/);
 for(const service of ['bookplate','candlr']){
  assert.ok(text('deployment/'+service+'/prepare.mjs').includes("vite:'"+v8+"'"));
 }
 assert.equal(json('deployment/candlr/2.4.0-p1-dependencies/package.json').overrides.vite,v8);
 for(const file of ['portal/package-lock.json','deployment/bookplate/security-package-lock.json',
  'deployment/candlr/security-package-lock.json','deployment/candlr/2.4.0-p1-dependencies/package-lock.json']){
  const slots=Object.entries(json(file).packages).filter(([k])=>k.endsWith('node_modules/vite'));
  assert.ok(slots.length,file);
  for(const [,v] of slots){
   assert.equal(v.version,v8,file);
   assert.equal(v.integrity,pins.get(v8),file);
   assert.equal(v.resolved,'https://registry.npmjs.org/vite/-/vite-'+v8+'.tgz',file);
  }
 }
 const base='deployment/maintenance/node-runtime-20261207/';
 const slim='deployment/maintenance/resume-slim/source-pins/';
 for(const file of ['pnpm-lock.yaml','pnpm-workspace.yaml'])assert.equal(text(slim+file),text(base+'resume/'+file));
 for(const [app,version] of [['resume',v8],['rallly',v7]]){
  const dir=base+app+'/';
  const lock=text(dir+'pnpm-lock.yaml');
  assert.ok(lock.includes('  vite@'+version+':\n    resolution: {integrity: '+pins.get(version)+'}'));
  assert.ok(lock.includes('  vite@'+version+'('));
  const refs=lock.matchAll(/^(?:  vite@| +vite: )(\d+\.\d+\.\d+)(?=\(|:$|$)/gm);
  assert.deepEqual([...new Set(Array.from(refs,r=>r[1]))],[version],app);
  if(app==='resume')assert.ok(text(dir+'pnpm-workspace.yaml').includes('  vite@8: '+version+'\n'));
  else {
   const pkg=json(dir+'package.json');
   assert.equal(pkg.devDependencies.vite,version);
   for(const selector of ['vite','vite@7','vite@7.3.1'])assert.equal(pkg.pnpm.overrides[selector],version);
  }
 }
});

test('Grist keeps archive tests on the maintained fork and the async image reader',()=>{
 const read=file=>readFileSync(new URL('../grist/'+file,import.meta.url),'utf8');
 const pkg=JSON.parse(read('js-dependencies/package.json'));
 const lock=read('js-dependencies/yarn.lock');
 const script=read('js-dependencies/prepare-source.sh');
 for(const path of ['js-dependencies/package.json','js-dependencies/yarn.lock','browser-security.patch','js-dependencies/build-compatibility.patch']){
  assert.ok(script.includes(createHash('sha256').update(read(path)).digest('hex')),path);
 }
 const vendors=[...lock.matchAll(/^  resolved "file:vendor\/([^#]+)#/gm)].map(m=>m[1]);
 assert.equal(vendors.length,5);
 assert.deepEqual([...script.matchAll(/^    [0-9a-f]{64}:(\S+\.tgz)$/gm)].map(m=>m[1]).sort(),vendors.sort());
 assert.equal(pkg.devDependencies.decompress,'npm:@xhmikosr/decompress@11.1.4');
 assert.ok(lock.includes('"decompress@'+pkg.devDependencies.decompress+'":\n  version "11.1.4"'));
 assert.doesNotMatch(lock,/^"?decompress@(?!npm:@xhmikosr\/decompress@11\.1\.4")/m);
 assert.equal(pkg.dependencies['image-size'],'2.0.4');
 assert.ok(lock.includes('image-size@2.0.4:\n  version "2.0.4"'));
 assert.doesNotMatch(lock,/^image-size@0\./m);
 assert.match(read('browser-security.patch'),/^\+import \{ imageSizeFromFile \} from "image-size\/fromFile";$/m);
});

test('selector fixes and the compatibility adapter agree across the supported builders',()=>{
 const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const digest=path=>createHash('sha256').update(text(path)).digest('hex');
 const markmap='toolbox/markmap/';
 const adapter=digest(markmap+'domutils-compat.mjs');
 const graph=JSON.parse(text(markmap+'package-lock.json')).packages;
 const dom=graph['node_modules/domutils'];
 assert.equal(dom.version,'4.1.2');
 for(const key of ['prebuild','predev']){
  assert.ok(JSON.parse(text(markmap+'package.json')).scripts[key].includes('node domutils-compat.mjs node_modules/domutils'));
 }
 const grist='grist/js-dependencies/';
 const yarn=text(grist+'yarn.lock');
 const entry=yarn.split(/\n\n/).filter(b=>b.startsWith('domutils@'));
 assert.equal(entry.length,1);
 assert.ok(entry[0].includes('version "4.1.2"') && entry[0].includes(dom.integrity));
 for(const name of ['package.json','yarn.lock']){
  assert.ok(text(grist+'prepare-source.sh').includes(digest(grist+name)));
 }
 for(const name of ['rallly','resume']){
  const dir='maintenance/node-runtime-20261207/'+name+'/';
  const lock=text(dir+'pnpm-lock.yaml');
  const build=text(dir+'build-in-container.sh');
  assert.ok(build.includes(adapter));
  assert.equal(build.match(/^apply_adapter$/gm)?.length,name==='resume'?2:1);
  assert.ok(lock.includes('  domutils@4.1.2:\n    resolution: {integrity: '+dom.integrity+'}'));
  assert.doesNotMatch(lock,/^  domutils@(?:[123]\.|4\.0\.)/m);
  assert.match(lock,/^  es-toolkit@1\.53\.1:$/m);
  assert.match(lock,/^  better-auth@1\.7\.31:$/m);
  if(name==='resume')for(const file of ['pnpm-lock.yaml','pnpm-workspace.yaml']){
   assert.equal(digest(dir+file),digest('maintenance/resume-slim/source-pins/'+file));
  }
 }
});
