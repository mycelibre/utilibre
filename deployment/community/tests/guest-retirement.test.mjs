// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const compose = path => JSON.parse(execFileSync('python3', ['-IB','-c',
  'import json,sys,yaml; print(json.dumps(yaml.safe_load(sys.stdin)["services"]))'],
{ input: read(path), encoding: 'utf8' }));
const groups = [
  ['community/compose.opengist.yaml',['opengist'],['gateway'],[]],
  ['community/compose.bytestash.yaml',['bytestash'],['gateway'],[]],
  ['community/compose.linkding.yaml',['linkding'],['gateway'],[]],
  ['projects/compose.yaml',['app'],['gateway'],['db']],
  ['trip/compose.yaml',['app','proxy'],['gateway'],[]],
  ['expanded/compose.yaml',['resume','penpot-frontend','penpot-backend','penpot-admin-console','penpot-exporter','penpot-valkey'],
    ['resume-gateway','penpot-gateway'],['resume-db','penpot-db','actual']],
  ['records/compose.yaml',['candlr'],[],['gateway','db','bookplate']],
];
for (const [file, hidden, gateways, retained] of groups) {
  test(file + ' excludes view-only applications and keeps recovery dependencies', () => {
    const services = compose(file);
    for (const id of hidden) assert.deepEqual(services[id].profiles,['retired-account'],id);
    for (const id of [...retained,...gateways]) {
      assert.ok(services[id] && !services[id].profiles,id);
      for(const dependency of Object.keys(services[id].depends_on ?? {})) {
        assert.ok(!hidden.includes(dependency),dependency);
      }
    }
    for (const id of gateways) {
      const gateway = services[id];
      assert.deepEqual(gateway.volumes,['../maintenance/retired-account.conf:/etc/nginx/nginx.conf:ro',
        '../maintenance/retired-account.inc:/etc/nginx/retired-account.inc:ro']);
      assert.ok(gateway.ports.length > 0 && gateway.ports.every(p => p.endsWith(':8080')));
      assert.equal(gateway.read_only,true);
    }
  });
}
test('records keeps the source offer, Bookplate and the two withdrawn listeners separate', () => {
  const config=read('records/nginx.conf');
  const blocks=config.split(/\n  server \{/).slice(1);
  assert.equal(blocks.length,3);
  for(const block of blocks.slice(0,2)) {
    assert.match(block,/include \/etc\/nginx\/retired-account\.inc;/);
    assert.doesNotMatch(block,/proxy_pass/);
  }
  assert.match(blocks[1],/location \/utilibre-source\//);
  assert.match(blocks[2],/proxy_pass/);
  assert.match(read('maintenance/retired-account.inc'),/return 410/);
});

test('retained SQLite snapshots never restart an app or publish a missing or changing database', () => {
  const script = read('community/offline_snapshot.py');
  assert.equal(execFileSync('python3',['-IB','-c',`
import tempfile,sys,hashlib,tarfile,sqlite3
from pathlib import Path
from unittest.mock import patch
src=sys.stdin.read()
ctx={'__file__': 'offline_snapshot.py'}
exec(compile(src,'offline_snapshot.py','exec',optimize=2),ctx)
for app, (filename,config) in ctx['DATABASES'].items():
 for case in ('good','mounted','raced','changed','missing','redirect','failed'):
  with tempfile.TemporaryDirectory() as folder:
   base=Path(folder).resolve()
   data=base/'community-data'/app
   source=base/'community'
   for path in [data,source/app,base/'community-private']: path.mkdir(parents=True)
   (base/'community-private'/config).write_text('fixture')
   (source/('compose.'+app+'.yaml')).write_text('fixture')
   control=data/filename
   if case!='missing':
    with sqlite3.connect(control) as db: db.execute('create table control(n int)')
    if case=='redirect':
     control.rename(data/'other')
     control.symlink_to(data/'other')
   calls=[]
   def docker(args,**kwargs):
    if args!=['docker','ps','--quiet','--filter','volume='+str(data)]:raise AssertionError('unexpected command')
    calls.append(1)
    if case=='failed':raise OSError()
    if case=='changed' and len(calls)==2:control.write_bytes(b'changed')
    return 'writer' if case=='mounted' or case=='raced' and len(calls)==2 else ''
   with patch('subprocess.check_output',docker),patch('subprocess.run',side_effect=AssertionError()):
    try:snap=ctx['snapshot'](app,base=base,source=source)
    except (RuntimeError,OSError):
     if case=='good':raise
    else:
     assert case=='good' and len(calls)==2
     for line in (snap/'SHA256SUMS').read_text().splitlines():
      digest,name=line.split()
      assert hashlib.sha256((snap/name).read_bytes()).hexdigest()==digest
     with tarfile.open(snap/'data.tar.gz') as archive:
      assert archive.extractfile(app+'/'+filename).read()==control.read_bytes()
   assert len(list(base.glob('community-backups/*/SHA256SUMS')))==int(case=='good')
print('ok')
`],{input:script,encoding:'utf8'}).trim(),'ok');
});

test('expanded backups reject retired writers and only recover Actual', async () => {
  const {checkWriters, writers}=await import('../../expanded/backup-services.mjs');
  const observe=services=>checkWriters((...args)=>{
    assert.deepEqual(args,['compose','--profile','retired-account','ps','--status','running','--services']);
    return services.join('\n');
  },['compose']);
  assert.deepEqual(writers,['actual']);
  const retained=['resume-db','penpot-db','resume-gateway','penpot-gateway','wakapi-gateway'];
  assert.deepEqual(observe(retained),[]);
  assert.deepEqual(observe([...retained,'actual']),['actual']);
  for (const id of [...groups.find(([path])=>path.startsWith('expanded/'))[1],'wakapi']) {
    assert.throws(()=>observe([...retained,id,'actual']),/withdrawn/);
  }
  assert.throws(()=>checkWriters(()=>{throw Error("unavailable")},[]),/unavailable/);
});
