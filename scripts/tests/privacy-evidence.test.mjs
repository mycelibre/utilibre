// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogEntry} from '../../portal/src/catalog/catalog.ts';
import {localizedServiceUrl} from '../../portal/src/catalog/locale-links.ts';
import {parseStatusServices} from '../../portal/server/status-targets.mjs';
import {checkControls,checkOperation} from '../privacy-evidence.mjs';

// One representative path through each service. Nothing here opens a client.
const modes={
  bentopdf:{mode:'local',labels:['local'],description:[/browser, not uploaded/,/navegador, sin subirlos/],
    network:[],storage:[],action:[],backend:[]},
  pairdrop:{mode:'transfer',labels:['local','server','external'],description:[/TURN relay/,/servidor TURN/],
    network:['socket:signal'],storage:[],action:['rtc:recipient'],backend:['signal']},
  translite:{mode:'provider',labels:['server','proxy'],description:[/selected translation/,/proveedores de traducción elegidos/],
    network:[],storage:['cookie:session'],action:['post:translate'],backend:['selected:translator'],provider:['text']},
  freshrss:{mode:'account',labels:['server','proxy'],description:[/stores account/,/guarda cuentas/],
    network:[],storage:['cookie:session'],action:['post:save'],backend:['reader:store']}
};
const channels=(network=[],storage=[])=>({network,storage});

for(const [service,m] of Object.entries(modes))for(const [i,language] of ['en','es'].entries())
test(service+' '+language+' permits only the requested operation and destination',()=>{
  const tool=catalogEntry(service);
  assert.equal(tool.operationalStatus,'operational');
  assert.deepEqual(tool.labels,m.labels);
  assert.match(tool.dataFlow[language],m.description[i]);
  assert.ok(tool.retention[language]&&(tool.launchLabel?.[language] || tool.name[language]));
  const origin='https://'+service+'.invalid/';
  const destination=localizedServiceUrl(service,origin,language,tool.launchPath);
  assert.equal(new URL(destination).origin,new URL(origin).origin);
  for(const entry of ['keyboard','mobile','direct'])for(const outcome of ['action','cancel','error']){
    const expectedUrl=origin+({bentopdf:language==='es'?'es/':'',pairdrop:'utilibre-language.html?lang='+language,
      translite:'?tl='+language,freshrss:''})[service];
    const policy={service,language,mode:m.mode,entry,destination:expectedUrl,outcome,
      discovery:channels(entry==='direct'?[]:['get:portal']),
      setup:channels(['get:tool',...m.network],m.storage),draft:channels(),action:channels(m.action),
      cancel:channels(),error:channels(),backend:outcome==='action'?m.backend:[],
      provider:outcome==='action'?m.provider:undefined,edge:['page']};
    // Capture abstract effects through an in-memory sink. No transport fallback.
    const steps=[];
    function capture(phase,network=[],storage=[]){
      steps.push({phase,complete:true,authorized:true,network,storage});
    }
    capture('discovery',entry==='direct'?[]:['get:portal']);
    capture('setup',service==='pairdrop'?['get:tool','socket:signal']:['get:tool'],
      ['translite','freshrss'].includes(service)?['cookie:session']:[]);
    capture('draft');
    const sent={pairdrop:['rtc:recipient'],freshrss:['post:save'],translite:['post:translate']};
    capture(outcome,outcome==='action'?sent[service]:[]);
    const controls={};
    // Send benign canaries through the same sink, outside the measured steps.
    for(const channel of ['network','storage','worker','socket']){
      const marker=channel+':control';
      const storage=channel==='storage'||channel==='worker';
      capture('control',storage?[]:[marker],storage?[marker]:[]);
      const captured=steps.pop();
      controls[channel]=captured?.[storage?'storage':'network']?.includes(marker);
    }
    const trace={service,language,mode:m.mode,entry,destination,outcome,steps,controls};
    const result=checkOperation(policy,trace);
    assert.equal(result.browser,'pass');
    assert.equal(checkOperation(policy,{...trace,destination:'https://other.invalid/'}).browser,'fail');
    assert.equal(result.edge,'unknown');
    assert.equal(result.backend,'unknown');
    if(service==='translite'&&outcome==='action'){
      assert.equal(result.provider,'unknown');
      const sent=checkOperation(policy,{...trace,backend:['selected:translator'],provider:['other']});
      assert.equal(sent.backend,'pass');
      assert.equal(sent.provider,'fail');
      assert.equal(sent.browser,'pass');
    }
    for(const [index,key,value] of [[2,'network','post:draft'],[0,'storage','cookie:id'],
      [1,'network','redirect:other'],[2,'storage','worker:cache'],[3,'network','socket:content'],
      [3,'network','rtc:other'],[3,'storage','database:draft']]){
      const copy=structuredClone(trace);
      copy.steps[index][key].push(value);
      assert.equal(checkOperation(policy,copy).browser,'fail');
    }
    for(const control of Object.keys(controls)){
      const copy=structuredClone(trace);
      delete copy.controls[control];
      assert.equal(checkOperation(policy,copy).browser,'unknown');
    }
    for(const channel of ['socket','worker']){
      const copy=structuredClone(trace);
      copy.steps[2][channel]=['draft'];
      assert.equal(checkOperation(policy,copy).browser,'fail');
    }
    const other=checkOperation(policy,{...trace,service:'other',backend:policy.backend,edge:['page']});
    assert.equal(other.browser,'fail');
    assert.notEqual(other.backend,'pass');
    assert.notEqual(other.edge,'pass');
    if(service==='translite'&&outcome!=='action'){
      const cancelled=checkOperation(policy,{...trace,provider:['text']});
      assert.equal(cancelled.browser,'pass');
      assert.equal(cancelled.provider,'fail');
    }
    steps[3].authorized=false;
    assert.equal(checkOperation(policy,trace).browser,'fail');
  }
});

test('withdrawn account has no launch address or valid readiness target',()=>{
  const entry=catalogEntry('grist');
  assert.equal(entry.operationalStatus,'unavailable');
  assert.equal(entry.configUrlKey,undefined);
  assert.deepEqual(parseStatusServices('grist=https://grist.utilibre.org/','192.0.2.1'),[]);
});

test('populated denial, grants, redaction controls and scan coverage are independently required',()=>{
  const plan={identity:'test-v2',own:['article'],other:['feed'],layers:['app','edge','error'],
    roles:{issuer:['sign'],portal:['display'],maintenance:['review'],relay:['send'],backup:['copy'],worker:['process']},
    benign:'public-control',privateMarker:'fictional-secret',scanner:'scanner-v1',lifecycle:'supported',
    findings:[{component:'app',level:'low',fix:'available'}],reviewed:0,expires:86400000};
  const logs={app:'public-control',edge:'public-control',error:'public-control'};
  const seen={identity:'test-v2',visible:['article'],otherVisible:['feed'],foreign:[],revoked:true,cleanup:true,
    roles:structuredClone(plan.roles),logs,scanner:'scanner-v1',packages:2,lifecycle:'supported',
    findings:[{component:'app',level:'low',fix:'available'}]};
  const check=(patch={},expected=plan)=>checkControls(expected,{...seen,...patch},100);
  assert.equal(check().status,'pass');
  assert.equal(check({logs:{...logs,edge:null}}).status,'unknown');
  for(const role of ['portal','maintenance','backup','worker','relay'])
    assert.equal(check({roles:{...seen.roles,[role]:['sign']}}).status,'fail');
  for(const patch of [{visible:[]},{otherVisible:[]},{foreign:['feed']},{revoked:false},{cleanup:false},
    {logs:{...logs,error:'public-control fictional-secret'}},{logs:{...logs,app:''}},
    {packages:0},{scanner:'unknown'},{lifecycle:'unsupported'},
    {findings:[{component:'app',level:'high',fix:'available'}]}]){
    const result=check(patch);
    assert.equal(result.status,'fail');
    assert.doesNotMatch(JSON.stringify(result),/public-control|fictional-secret|article|feed/);
  }
  assert.equal(check({packages:0,findings:[]},{...plan,findings:[]}).status,'fail');
  assert.equal(check({},{...plan,expires:32*86400000}).status,'fail');
  const grants={...plan.roles,worker:['sign']};
  assert.throws(()=>check({roles:grants},{...plan,roles:grants}),/controls/);
  assert.throws(()=>check({},{...plan,layers:['app','app']}),/controls/);
  assert.throws(()=>check({},{...plan,own:[null]}),/controls/);
});
