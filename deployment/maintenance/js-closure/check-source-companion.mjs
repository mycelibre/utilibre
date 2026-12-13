// Compile only two hash-locked, disposable source files; never load Grist.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import ts from '../../../portal/node_modules/typescript/lib/typescript.js';

assert.equal(ts.version,'6.0.3','Reviewed compiler changed');
const [beforeFile,afterFile]=process.argv.slice(2);
for(const file of [beforeFile,afterFile]){
 assert(/^\/tmp\/utilibre-grist-source-[^/]+\/(before|after)\.ts$/.test(file),'Expected disposable source');
 assert.equal(realpathSync(file),file);
}
const before=readFileSync(beforeFile,'utf8'),after=readFileSync(afterFile,'utf8');
const changes=[
 ['import imageSize from "image-size";','import { imageSizeFromFile } from "image-size/fromFile";'],
 ['      dimensions = await bluebird.fromCallback((cb: any) => imageSize(fileData.absPath, cb));','      dimensions = await imageSizeFromFile(fileData.absPath);'],
];
let reviewed=before;
for(const [old,next] of changes){assert.equal(reviewed.split(old).length,2);reviewed=reviewed.replace(old,next);}
assert(after===reviewed,'Companion changes more than the two approved API statements');
const compile=source=>ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}});
const a=compile(before),b=compile(after);
for(const result of [a,b])assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const substitutions=[
 // TypeScript names the new binding after the import's basename. The existing
 // runtime adapter retains image_size_1; the source compiler names it fromFile_1.
 // Compare the two exact statements with that explicit binding change only.
 ['const image_size_1 = __importDefault(require("image-size"));','const fromFile_1 = require("image-size/fromFile");'],
 ['dimensions = await bluebird.fromCallback((cb) => (0, image_size_1.default)(fileData.absPath, cb));','dimensions = await (0, fromFile_1.imageSizeFromFile)(fileData.absPath);'],
];
let compiled=a.outputText;
for(const [old,next] of substitutions){assert.equal(compiled.split(old).length,2);compiled=compiled.replace(old,next);}
assert(b.outputText===compiled,'Compiled output diverges from the two reviewed API changes');
console.log(JSON.stringify({passed:true,sourceStatements:2,compiledSubstitutions:2,compiler:ts.version,scope:'exact source/compiled correspondence; native library behavior checked separately'}));
