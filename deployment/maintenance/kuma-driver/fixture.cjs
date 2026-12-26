// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Runs only inside the disposable, network-disabled application container.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createServer} = require('node:http');
const {io} = require('socket.io-client');
const phase = process.argv[2];
assert(['initial', 'candidate', 'rollback', 'reapply'].includes(phase));
assert(fs.existsSync('/app/data/.isolated-kuma-driver'));
const username = 'fixture';
const password = fs.readFileSync(0, 'utf8');
assert.match(password, /^[a-f0-9]{64}$/);
const socket = io('http://127.0.0.1:3001', {transports: ['websocket']});
const timer = setTimeout(() => process.exit(2), 55000);
async function emit(event, ...args) {
  const reply = await socket.timeout(15000).emitWithAck(event, ...args);
  assert(reply?.ok, 'Rejected ' + event);
}
// The fixture is network-disabled. Only a loopback HTTP sink sees synthetic messages.
async function delivery() {
  const events = [];
  const sink = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      events.push([req.method, req.url, JSON.parse(body).msg]);
      res.writeHead(req.url === '/fail' ? 503 : 200);
      res.end();
    });
  });
  await new Promise((resolve, reject) => {
    sink.once('error', reject);
    sink.listen(0, '127.0.0.1', resolve);
  });
  try {
    for (const route of ['/fail', '/retry']) {
      const result = await socket.timeout(10000).emitWithAck('testNotification', {
        name: 'Fictional', type: 'webhook', httpMethod: 'post', webhookContentType: 'json',
        webhookURL: 'http://127.0.0.1:' + sink.address().port + route,
      });
      assert.equal(result?.ok, route === '/retry');
    }
    assert.deepEqual(events, [['POST', '/fail', 'Fictional Testing'], ['POST', '/retry', 'Fictional Testing']]);
  } finally { sink.close(); }
}

async function run() {
  await new Promise(resolve => socket.once('info', resolve));
  if (phase === 'initial') await emit('setup', username, password);
  let list;
  socket.on('monitorList', monitors => { list = monitors; });
  await emit('login', {username, password, token: ''});
  await delivery();
  if (phase === 'initial') for (const type of ['http', 'port']) await emit('add', {
    type, name: type + ' fixture', hostname: '127.0.0.1', port: 3001,
    url: 'http://127.0.0.1:3001/', method: 'GET', interval: 60, retryInterval: 60,
    maxretries: 0, active: false, accepted_statuscodes: ['200-299'], notificationIDList: {},
    conditions: [], timeout: 20, resendInterval: 0, maxredirects: 0, ignoreTls: false, upsideDown: false,
  });
  if (phase === 'candidate') await emit('add', {
    type: 'http', name: 'Fictional loopback', url: 'http://127.0.0.1:3001/', method: 'GET',
    interval: 60, retryInterval: 60, maxretries: 0, active: false, accepted_statuscodes: ['200-299'],
    notificationIDList: {}, conditions: [], timeout: 20, resendInterval: 0,
    maxredirects: 0, ignoreTls: false, upsideDown: false,
  });
  await emit('getMonitorList');
  const items = Object.values(list);
  const expected = ['http fixture', 'port fixture'];
  if (phase !== 'initial') expected.push('Fictional loopback');
  assert.deepEqual(items.map(i => i.name).sort(), expected.sort());
  for (const type of ['http', 'port']) {
    assert.equal(items.find(i => i.name === type + ' fixture').type, type);
  }
  if (phase === 'reapply') {
    for (const item of items) await emit('deleteMonitor', item.id, false);
    await emit('getMonitorList');
    assert.equal(Object.keys(list).length, 0);
  }
}
run().catch(() => { process.exitCode = 1; }).finally(() => {
  socket.close();
  clearTimeout(timer);
});
