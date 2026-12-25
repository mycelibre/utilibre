// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Runs only inside the disposable, network-disabled application container.
const assert = require('node:assert/strict');
const fs = require('node:fs');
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
async function run() {
  await new Promise(resolve => socket.once('info', resolve));
  if (phase === 'initial') await emit('setup', username, password);
  let list;
  socket.on('monitorList', monitors => { list = monitors; });
  await emit('login', {username, password, token: ''});
  if (phase === 'candidate') await emit('add', {
    type: 'http', name: 'Fictional loopback', url: 'http://127.0.0.1:3001/', method: 'GET',
    interval: 60, retryInterval: 60, maxretries: 0, active: false, accepted_statuscodes: ['200-299'],
    notificationIDList: {}, conditions: [], timeout: 20, resendInterval: 0,
    maxredirects: 0, ignoreTls: false, upsideDown: false,
  });
  await emit('getMonitorList');
  const items = Object.values(list);
  if (phase === 'initial') return assert.equal(items.length, 0);
  assert(items.length === 1 && items[0].name === 'Fictional loopback');
  if (phase === 'reapply') {
    await emit('deleteMonitor', items[0].id, false);
    await emit('getMonitorList');
    assert.equal(Object.keys(list).length, 0);
  }
}
run().catch(() => { process.exitCode = 1; }).finally(() => {
  socket.close();
  clearTimeout(timer);
});
