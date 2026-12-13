import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [former, fixed, out, compiler] = process.argv.slice(2).map(p=>resolve(p));
assert(former && fixed && out && compiler);
const require = createRequire(import.meta.url);
const ts = require(compiler);
assert.equal(ts.version, '6.0.3');
const digest = value => createHash('sha256').update(value).digest('hex');
const read = path => readFileSync(path,'utf8');
const packageVersion = path => JSON.parse(read(path+'/package.json')).version;
assert.equal(packageVersion(former),'6.2.2');
assert.equal(packageVersion(fixed),'8.1.0');
const normalize = source => source.replace(/\/\*\*[\s\S]*?\*\//g,'').replace(/\/\/#.*$/gm,'')
  .replace(/declare type/g,'type').replace(/\s+/g,'');
assert.equal(normalize(read(former+'/lib/es/types.d.ts')),normalize(read(fixed+'/dist/types.d.ts')));
const formats = {
  es: ts.ModuleKind.ES2020,
  commonjs: ts.ModuleKind.CommonJS,
};
const compiled={};
for(const [folder,kind] of Object.entries(formats)){
  mkdirSync(out+'/'+folder,{recursive:true});
  for(const name of ['parse','stringify']){
    const source=read(fixed+'/src/'+name+'.ts');
    const result=ts.transpileModule(source,{fileName:name+'.ts',reportDiagnostics:true,
      compilerOptions:{module:kind,target:ts.ScriptTarget.ES2018,removeComments:false,
       newLine:ts.NewLineKind.LineFeed,sourceMap:false}});
    assert.deepEqual(result.diagnostics,[]);
    const relative=folder+'/'+name+'.js';
    writeFileSync(out+'/'+relative,result.outputText,{mode:0o644});
    compiled[relative]={baselineSHA256:digest(read(former+'/lib/'+relative)),
      patchedSHA256:digest(result.outputText),upstreamSourceSHA256:digest(source)};
  }
}
writeFileSync(out+'/implementation.json',JSON.stringify({baseline:'6.2.2',upstreamImplementation:'8.1.0',
 compiler:ts.version,retained:['package.json','index.js','types.js','declarations'],compiled},null,2)+'\n');
