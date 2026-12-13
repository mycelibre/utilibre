// Native npm archive dependency only; use a disposable network-none container
// with /tmp tmpfs. Never unpack into a production document directory.
const fs=require('node:fs/promises'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const path='/usr/local/lib/node_modules/npm/node_modules/tar';
const provenance=require(path+'/UTILIBRE-BACKPORT.json');
assert.equal(require(path+'/package.json').version,'7.5.21+utilibre.20261212.4');
assert.equal(provenance.version,'7.5.21+utilibre.20261212.4');
const tar=require(path);
(async()=>{
 for(const [file,expected] of [['commonjs',provenance.compiledCommonJsSha256],['esm',provenance.compiledEsmSha256]]){
  assert.equal(createHash('sha256').update(await fs.readFile(`${path}/dist/${file}/index.min.js`)).digest('hex'),expected);
 }
 await fs.mkdir('/tmp/source');await fs.mkdir('/tmp/result');
 await fs.writeFile('/tmp/source/example.txt','Fictional café');
 await tar.c({cwd:'/tmp/source',file:'/tmp/example.tar'},['example.txt']);
 const names=[];
 const listing=tar.t({onReadEntry:entry=>names.push(entry.path)});
 const gzip=require('node:zlib').gzipSync(await fs.readFile('/tmp/example.tar'));
 listing.end(gzip);
 assert.deepEqual(names,['example.txt']);
 await tar.x({cwd:'/tmp/result',file:'/tmp/example.tar'});
 assert.equal(await fs.readFile('/tmp/result/example.txt','utf8'),'Fictional café');
 console.log(`npm tar ${provenance.version} payload and archive round trip passed.`);
})().catch(e=>{console.error(e.message);process.exitCode=1});
