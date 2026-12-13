// Isolated regression adapter. Accepts only a temporary candidate file; no service calls.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import ts from '../../portal/node_modules/typescript/lib/typescript.js';

const file=process.argv[2];
const kind=process.argv[3];
if(!file||!/^\/tmp\/utilibre-repair-[^/]+\/(candidate|baseline)\.ts$/.test(file))throw Error('Expected an isolated repair candidate');
if(!['ittools','omnitools'].includes(kind))throw Error('Expected a reviewed generator kind');
if(realpathSync(file)!==file)throw Error('Candidate must be a regular isolated file');
const source=readFileSync(file,'utf8');
if(!source.includes('utilibreSecureToken(')||source.includes('shuffleString(')||source.includes('Math.random(')){
 console.error('INSECURE_BASELINE: token generation still uses the old shuffle path');
 process.exit(2);
}
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function create(crypto){
 const exports={};
 runInNewContext(compiled,{exports,crypto,Uint32Array,Math:{...Math,random(){throw Error('Math.random must not run')}}});
 return kind==='ittools'?exports.createToken:exports.generatePassword;
}
const make=create(webcrypto);
if(kind==='ittools'){
 assert.match(make({length:64,withUppercase:false,withLowercase:false,withNumbers:true,withSymbols:false}),/^[0-9]{64}$/);
 assert.match(make({length:64,alphabet:'ABC'}),/^[ABC]{64}$/);
 assert.equal(make({length:0,alphabet:'ABC'}),'');
 assert.throws(()=>create(undefined)({length:12,alphabet:'ABC'}),/Secure random generation is unavailable/);
}else{
 const numbers={length:'64',includeLowercase:false,includeUppercase:false,includeNumbers:true,includeSymbols:false};
 assert.match(make(numbers),/^[0-9]{64}$/);
 assert.equal(make({...numbers,length:'0'}),'');
 assert.equal(make({...numbers,includeNumbers:false}),'');
 assert(!/[iIl0O]/.test(make({...numbers,includeNumbers:false,includeLowercase:true,includeUppercase:true,avoidAmbiguous:true})));
 assert.throws(()=>create(undefined)(numbers),/Secure random generation is unavailable/);
}
console.log(`${kind} candidate: generator options, WebCrypto, and fail-closed behavior passed.`);
