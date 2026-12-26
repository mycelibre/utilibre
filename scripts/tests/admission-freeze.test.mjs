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

test('the Utilibre sign-in restriction outlasts the general provider pause', () => {
  for (const accountAccess of ['invite-required', 'closed-registration']) {
    assert.throws(() => checkAdmission([{providerId: 'new-app', accountAccess}], endsAt), /Review independent or guest/);
    assert.throws(() => checkAdmission([{providerId: 'bentopdf', accountAccess}], endsAt), /Review independent or guest/);
  }
  for (const now of [endsAt - 1, endsAt]) {
    checkAdmission(['rallly', 'wishlist', 'vikunja', 'actual', 'wallabag', 'fmd'].map(providerId => ({providerId, accountAccess: 'invite-required'})), now);
    for (const providerId of ['grist','donetick','kitchenowl','wakapi','opengist','linkding','bytestash','projects','trip','reactive-resume','penpot','candlr']) {
      const withdrawn = {providerId, operationalStatus: 'unavailable', accountAccess: 'closed-registration'};
      checkAdmission([withdrawn], now);
      for (const drift of [{accountAccess: undefined}, {accountAccess: 'invite-required'}, {operationalStatus: 'operational'}]) {
        assert.throws(() => checkAdmission([{...withdrawn, ...drift}], now), /withdrawn/);
      }
    }
  }
});
