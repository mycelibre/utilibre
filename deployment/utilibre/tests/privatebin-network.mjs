// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {isIPv4} from 'node:net';

// On a host without free Docker subnets, join only the disposable
// container's network namespace for each loopback connection.
export const isolated = process.env.PRIVATEBIN_TEST_NETWORK === 'none';

export function fixtureTarget(container, network, loopback = isolated) {
  if (loopback) {
    assert.equal(container.HostConfig.NetworkMode, 'none');
    const pid = container.State.Pid;
    assert(container.State.Running && Number.isSafeInteger(pid) && pid > 1);
    return String.raw`EXEC:nsenter -t ${pid} -n socat STDIO TCP4\:127.0.0.1\:8080`;
  }
  const ip = container.NetworkSettings.Networks[network].IPAddress;
  assert(isIPv4(ip));
  return `TCP4:${ip}:8080`;
}
