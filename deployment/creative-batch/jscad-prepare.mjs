import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,cpSync,writeFileSync,readFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
const root='/opt/utilibre/evaluation-src/jscad-20261011';
if(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()!=='f245ea3a5072024b789f276c6fb9ce6c3eb3fd0d')throw Error('Unexpected JSCAD source');
const source=readFileSync(root+'/packages/web/demo.html','utf8');
if(createHash('sha256').update(source).digest('hex')!=='5dc51a97e812541c4b46f2306c1692a23d6ea16f5c2b567fcf06b5c4e244744e')throw Error('Review changed JSCAD entry document');
const html=source.replace("{name: 'jscad1'}","{name: 'jscad1', logging: false}")
  .replace('<title>JSCAD - JavaScript CAD</title>',`<title>JSCAD online – Model in JavaScript and export STL | Utilibre</title>
    <link rel="canonical" href="https://jscad.utilibre.org/">`)
  .replace(/<meta name="description" content="[^"]+"\/>/, '<meta name="description" content="Create a 3D model in JavaScript, preview it and export an STL file in your browser. Try a sample project with no account or installation."/>')
  .replace('<h1>Please enable JavaScript to use this website</h1>', `<h1>JSCAD online</h1>
      <p>The editor needs JavaScript. You can read the <a href="https://utilibre.org/en/guides/code-to-3d">JSCAD tutorial and download the example</a> without it.</p>
      <p lang="es">El editor requiere JavaScript. Sin activarlo, podés <a href="https://utilibre.org/es/guias/codigo-a-3d">leer la guía de JSCAD y descargar el ejemplo</a>.</p>`);
// An explicit staging destination must be new. Never fall back to the
// deployment path when a caller mistypes a staging argument.
const staging=process.argv.length>2;
if(staging&&(process.argv.length!==4||process.argv[2]!=='--stage'||!isAbsolute(process.argv[3])))throw Error('Expected --stage /new/absolute/path');
const dest=staging?process.argv[3]:'/opt/utilibre/creative-batch/sites/jscad';
mkdirSync(dest,{recursive:!staging});
for(const name of ['css','data','dist','fonts','imgs','locales'])cpSync(root+'/packages/web/'+name,dest+'/'+name,{recursive:true});
cpSync(root+'/packages/examples',dest+'/examples',{recursive:true});
cpSync(root+'/LICENSE',dest+'/LICENSE');
writeFileSync(dest+'/index.html',html);
console.log('Prepared JSCAD and local assets without the remote proxy.');
