import {execFileSync} from 'node:child_process';
import {writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const source=process.argv[2]||'/opt/utilibre/evaluation-src/candlr-20261011';
if(execFileSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8'}).trim()!=='c8ac0eb11703e92c6daa3ad7908f2f219265e1a3')throw Error('Unexpected Candlr source');
// The historical Vite-only layer cannot carry selector dependency replacements.
const lock=readFileSync(new URL('./security-package-lock.json',import.meta.url));
if(createHash('sha256').update(lock).digest('hex')!=='5719a2f0f8c9e04b6fc3c42c3591f22faed0a5f64199716bf68427c2894f0fa9')throw Error('Unexpected Candlr frontend lock');
const file='frontend/src/pages/about.astro';
const text=execFileSync('git',['show','HEAD:'+file],{cwd:source,encoding:'utf8'});
if(!text.includes('if (currentVersion !== "dev")'))throw Error('Update check changed');
writeFileSync(source+'/'+file,text.replace('if (currentVersion !== "dev")','if (currentVersion !== "dev" && process.env.UTILIBRE_DISABLE_UPDATE_CHECK !== "true")'));
const original=p=>execFileSync('git',['show','HEAD:'+p],{cwd:source,encoding:'utf8'});
let settings=original('frontend/src/pages/settings.astro');
// Keep element IDs for upstream event wiring but make unsupported controls inert.
settings=settings.replace(/<details class="group pb-5 border-b">[\s\S]*?<\/details>/g,block=>
 /id="(?:ntfy|discord|telegram|pushover|gotify|webpush)-enabled"/.test(block)?block.replace('<details ','<details hidden inert '):block);
settings=settings.replace('Click a channel to configure it.','Email reminders are available here. External notification providers and address-book sync are disabled on this instance.');
settings=settings.replace(/<section class="card p-6">\s*<h2 class="text-sm font-medium mb-1">Address book sync<\/h2>/,'<section hidden inert class="card p-6"><h2 class="text-sm font-medium mb-1">Address book sync</h2>');
writeFileSync(source+'/frontend/src/pages/settings.astro',settings);
let events=original('frontend/src/pages/events.astro');
events=events.replace('id="form-image-url"','disabled aria-label="Remote image URLs are unavailable; choose a local image file" id="form-image-url"').replace('id="form-image-url-btn"','disabled id="form-image-url-btn"');
writeFileSync(source+'/frontend/src/pages/events.astro',events);
const pkg=JSON.parse(original('frontend/package.json'));
pkg.dependencies.dompurify='3.5.0';
pkg.engines.node='>=22.23.4';
pkg.dependencies.astro='7.4.7';
pkg.dependencies['@astrojs/node']='11.1.12';
pkg.overrides={...pkg.overrides,domutils:'4.1.2','css-select':'7.0.0','css-what':'8.1.0',sharp:'0.35.5','smol-toml':'1.9.0','source-map-js':'1.2.2',undici:'8.12.2',vite:'8.3.7'};
writeFileSync(source+'/frontend/package.json',JSON.stringify(pkg,null,2)+'\n');
writeFileSync(source+'/frontend/package-lock.json',lock);
console.log('Candlr automatic upstream version request disabled through the instance environment setting.');
