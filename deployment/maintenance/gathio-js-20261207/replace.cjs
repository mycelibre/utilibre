const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const plan=require('/input/plan.json');
for(const row of plan){
  assert(row.path.startsWith('/srv/gathio/node_modules/.pnpm/'));
  assert.equal(fs.realpathSync(row.path),row.path);
  assert.equal(require(join(row.path,'package.json')).version,row.version);
}
for(const {path,name,new:version} of plan){
  for(const entry of fs.readdirSync(path)){
    if(entry!=='node_modules')fs.rmSync(join(path,entry),{recursive:true});
  }
  fs.cpSync('/input/modules/'+name,path,{recursive:true});
  assert.equal(JSON.parse(fs.readFileSync(join(path,'package.json'),'utf8')).version,version);
}
