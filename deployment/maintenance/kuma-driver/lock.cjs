// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Appended to the pinned installer in a disposable build context.
const manifest = require('/app/package.json');
assert.equal(manifest.dependencies.mssql, '~12.0.0');
const lock = require('/app/package-lock.json');
assert.equal(lock.packages[''].dependencies.mssql, '~12.0.0');
manifest.dependencies.mssql = lock.packages[''].dependencies.mssql = '12.8.9';
for (const {location,previous,version,tarball,integrity} of packages) {
 const key='node_modules/'+location;
 assert.equal(lock.packages[key]?.version,previous??undefined);
 const pkg=require(path.join(root,location,'package.json'));
 const row={version,resolved:tarball,integrity};
 for(const k of ['license','dependencies','engines','peerDependencies','optionalDependencies','bin']) if(pkg[k])row[k]=pkg[k];
 lock.packages[key]=row;
}
fs.writeFileSync('/app/package.json',JSON.stringify(manifest,null,4)+'\n');
fs.writeFileSync('/app/package-lock.json',JSON.stringify(lock,null,4)+'\n');
const sql=require('/app/node_modules/mssql');
const pool=new sql.ConnectionPool({server:'localhost',options:{encrypt:true}});
assert.equal(pool.connected,false);
