// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedPayload} from './ncurses-payload.mjs';

const item = {id: 'CVE-2025-69720', installed: '6.5+20250216-2+dhi4', type: 'debian', package: 'ncurses-bin'};
const records = [
 {"path": "/usr/bin/captoinfo", "type": "symlink", "target": "tic"},
 {"path": "/usr/bin/clear", "type": "regular", "sha256": "647d1c008918704a09eb4a42b3836517b26034c44eb3e1ad2438f5f168711314"},
 {"path": "/usr/bin/infocmp", "type": "regular", "sha256": "a593ad5223edefd8e740be39e689b7d56a4de59c18ffb1ab3f90bc72a47cf545"},
 {"path": "/usr/bin/infotocap", "type": "symlink", "target": "tic"},
 {"path": "/usr/bin/reset", "type": "symlink", "target": "tset"},
 {"path": "/usr/bin/tabs", "type": "regular", "sha256": "677fd91411108c371b16e03aee5cc6ec8ff98ef11f649ef2a2ff293b24a4dc7e"},
 {"path": "/usr/bin/tic", "type": "regular", "sha256": "f201b2ad0a85d89c1895ed5495885f2c13c9ff638b43ffe7e6c2eb661e0e8621"},
 {"path": "/usr/bin/toe", "type": "regular", "sha256": "9e3d4251c41bdf0ddcc9f01ab05a3c9afe7b11aa50e2011071f57a9b06cf58d9"},
 {"path": "/usr/bin/tput", "type": "regular", "sha256": "3b3c533441f2cf6b7acf4edd978785ac4ba80a15b6dc19ec4f2d9cdad8fbc8db"},
 {"path": "/usr/bin/tset", "type": "regular", "sha256": "54ae9194c807f280f1fe28dca18d1e512ffd70815ebde90cee8dbfb8dd3ec61c"},
];
const inventory = {package: item.package, installed: item.installed, records};

test('reconstruct the retained CLI manifest independently of directory order', () => {
 const payload = checkedPayload(item, {...inventory, records: [...records].reverse()});
 assert.equal(payload.files.length, records.length);
 assert.equal(payload.archive, '54821f5e17572f0badc7059efefb54fb54d9e8a28449274f478735314f22474d');
});

test('reject other packages, advisory IDs, missing files, duplicate paths and changed link targets', () => {
 for (const change of [{package: 'libtinfo6'}, {id: 'CVE-2025-6141'}, {installed: '6.4-4+utilibre1'}]) {
  assert.throws(() => checkedPayload({...item, ...change}, inventory));
 }
 for (const changes of [
  records.slice(1), [...records, records[0]], records.filter(r => r.path !== '/usr/bin/infocmp'),
  records.map(r => r.type === 'symlink' ? {...r, target: 'other'} : r),
  records.map(r => r.type === 'regular' ? {...r, sha256: '0'.repeat(64)} : r),
 ]) assert.throws(() => checkedPayload(item, {...inventory, records: changes}));
});
