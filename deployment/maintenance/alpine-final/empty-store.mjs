// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';

// For an authorized same-engine release only. The caller supplies operations
// bound to the exact container ID, with short timeouts, and owns rollback.
// Never inspect key names or values. INFO covers databases other than db0.
export async function stopEmptyStore({command, stop, now = () => performance.now()}) {
  const empty = async () => {
    assert.equal(await command('INFO', 'keyspace'), '# Keyspace', 'Store has keys or returned an invalid inventory');
    assert.equal(await command('DBSIZE'), '0', 'Store is not empty');
  };
  await empty();
  const started = now();
  // Automatic expiry also covers a failed control connection. Keep a wide
  // margin over the stop timeout, and abandon if the second check is slow.
  const pause = await command('CLIENT', 'PAUSE', '60000', 'WRITE');
  try {
    assert.equal(pause, 'OK');
    await empty();
    assert(now() - started < 5000, 'Stale store observation');
    await stop(8);
  } catch (error) {
    await command('CLIENT', 'UNPAUSE').catch(() => {});
    throw error;
  }
}
