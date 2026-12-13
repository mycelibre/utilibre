const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { readFileSync } = require('node:fs');
const { Worker } = require('node:worker_threads');
const { execFileSync } = require('node:child_process');
const root = '/app/node_modules/.pnpm/cross-env@10.1.0/node_modules/cross-env';
const fromConsumer = createRequire(root+'/package.json');
const provider = fromConsumer.resolve('cross-spawn');
const ver = fromConsumer('cross-spawn/package.json').version;
assert.equal(process.platform, 'linux');
assert.equal(ver, process.argv[2]);
const bridge = provider.split('/node_modules/cross-spawn/')[0];
assert(provider.includes('/cross-spawn@'+ver+'/node_modules/cross-spawn/'));
assert.equal(fromConsumer('cross-spawn/package.json').dependencies.which, '^2.0.1');
const crossSpawn = fromConsumer('cross-spawn');
const runSync = crossSpawn.sync(process.execPath,['-p','String(7*6)'],{encoding:'utf8'});
assert.equal(runSync.status,0);
assert.equal(runSync.stdout.trim(),'42');
const packageFile = JSON.parse(readFileSync(root+'/package.json'));
const entry = root+'/'+packageFile.bin['cross-env'];
const result = execFileSync(process.execPath,[entry,'RSSHUB_WORKER_LABEL=feeds',
    process.execPath,'-p','process.env.RSSHUB_WORKER_LABEL'],{encoding:'utf8'});
assert.equal(result.trim(),'feeds');
async function check(){
    const workerResult = await new Promise((resolve,reject) => {
        const worker = new Worker(`
          const { parentPort, workerData } = require('node:worker_threads');
          const subprocess = require(workerData.provider);
          let out = '';
          const child = subprocess(process.execPath, ['-p', 'String(6+7)']);
          child.stdout.on('data', b => out += b);
          child.on('error', e => { throw e; });
          child.on('close', code => parentPort.postMessage({code,output:out.trim()}));
        `,{eval:true,workerData:{provider}});
        worker.once('message',resolve); worker.once('error',reject);
    });
    assert.deepEqual(workerResult,{code:0,output:'13'});
    console.log(JSON.stringify({version:ver,platform:process.platform,provider,packageDirectory:bridge,
       nodeVersion:process.version,sync:true,crossEnv:true,asyncWorker:true}));
}
check().catch(error=>{console.error(error);process.exitCode=1;});
