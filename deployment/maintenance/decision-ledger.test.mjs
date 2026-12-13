import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {arrayEntries, replaceDecisions} from './decision-ledger.mjs';

async function collect(chunks) {
  const values = [];
  for await (const entry of arrayEntries(chunks)) values.push(entry);
  return values;
}

test('reads compact and formatted ledgers across arbitrary chunk boundaries', async () => {
  const records = [{key: 'a', message: 'quoted "\\ and ],{} 🪿', condition: {keys: [2,3]}}, {key: 'b'}];
  for (const indent of [0,2]) {
    const json = ' \r\n' + JSON.stringify(records,null,indent) + '\n';
    for (let size = 1; size <= json.length; ++size) {
      const chunks = [];
      for (let offset=0;offset<json.length;offset+=size) chunks.push(json.slice(offset,offset+size));
      assert.deepEqual(await collect(chunks), records);
    }
  }
  assert.deepEqual(await collect(['[',' \r\n',']']), []);
});

test('rejects malformed or incomplete ledgers', async () => {
  for (const text of ['', '{}','[{},]', '[,{}]', '[{} {}]', '[{]', '[{}', '[] []', '[{"x":"text}]', '[\u00a0]']) {
    await assert.rejects(collect([...text]), SyntaxError);
  }
});

test('updates exact keys, preserves unrelated records and leaves corrupt input untouched', async () => {
  const dir=await mkdtemp(join(tmpdir(),'utilibre-ledger-'));
  const path=join(dir,'decisions.json');
  try {
    const unrelated={key:'z',reason:'a\u2028b',extra:{field:3}};
    const replacement={key:'target',reason:'updated'};
    await replaceDecisions(path,[unrelated]);
    await writeFile(path,JSON.stringify([{key:'target'},unrelated,{key:'target'}]));
    await replaceDecisions(path,[replacement]);
    assert.equal(await readFile(path,'utf8'), JSON.stringify([unrelated,replacement],null,2)+'\n');
    const damaged='[{"key":"historical"},';
    await writeFile(path,damaged);
    await assert.rejects(replaceDecisions(path,[replacement]));
    assert.equal(await readFile(path,'utf8'),damaged);
    await assert.rejects(readFile(path+'.tmp'), {code:'ENOENT'});
  } finally {await rm(dir,{recursive:true,force:true});}
});
