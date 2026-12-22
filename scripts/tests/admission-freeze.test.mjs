// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAdmission, endsAt} from '../../portal/scripts/admission-freeze.ts';

test('pause blocks new providers and activating the withheld app during the window', () => {
  const unknown = [{providerId: 'another-reader'}];
  assert.throws(() => checkAdmission(unknown, endsAt - 1), /paused/);
  assert.throws(() => checkAdmission(unknown, NaN), /Invalid/);
  assert.throws(() => checkAdmission([{providerId: 'microstudio', operationalStatus: 'operational'}], endsAt - 1), /paused/);
  checkAdmission(unknown, endsAt);
});
test('existing tools, new tasks using an existing tool and removals are allowed', () => {
  checkAdmission([], endsAt - 1);
  checkAdmission([{providerId: 'omnitools'}, {providerId: 'omnitools'},
    {providerId: 'microstudio', operationalStatus: 'not-deployed'}], endsAt - 1);
});
