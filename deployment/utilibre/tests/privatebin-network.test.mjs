// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {fixtureTarget} from './privatebin-network.mjs';

test('PrivateBin fixture uses only a running, network-disabled test container', () => {
  const instance = (Pid, NetworkMode = 'none', Running = true) => ({
    HostConfig: {NetworkMode}, State: {Pid, Running}
  });
  assert.equal(fixtureTarget(instance(1234), 'fixture', true),
    String.raw`EXEC:nsenter -t 1234 -n socat STDIO TCP4\:127.0.0.1\:8080`);
  for (const invalid of [instance(0), instance(1), instance(-3), instance('7 -m'), instance(1.5),
    instance(4, 'host'), instance(15, 'bridge'), instance(21, 'none', false)]) {
    assert.throws(() => fixtureTarget(invalid, 'fixture', true));
  }
});

test('PrivateBin bridge compatibility mode uses only a valid fixture address', () => {
  const instance = IPAddress => ({NetworkSettings: {Networks: {fixture: {IPAddress}}}});
  assert.equal(fixtureTarget(instance('192.0.2.7'), 'fixture', false), 'TCP4:192.0.2.7:8080');
  assert.throws(() => fixtureTarget(instance('bad'), 'fixture', false));
  assert.throws(() => fixtureTarget(instance('192.0.2.7'), 'other', false));
});
