// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, renameSync, writeFileSync, openSync, constants, closeSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, join } from 'node:path';

import {checkGeneration} from '../pack/membership.mjs';

export const policy = 'native-20261225-v3';
export const receipt = 'verification.json';
const scopes = {
  identity: ['postgres-owner-archives', 'identity.dump', 'data.tar.gz', 'private-config.tar.gz'],
  expanded: ['postgres-sqlite', 'resume.dump', 'penpot.dump', 'files.tar.gz', 'private-config.tar.gz'],
  community: ['community-databases', 'rallly.dump', 'pollaris.dump', 'pollaris-private.tar.gz',
    'private-config.tar.gz', 'fmd.sqlite', 'kuma.sqlite', 'mumble.sqlite', 'additional-private-config.tar.gz'],
  spliit: ['postgres-schema', 'spliit.dump', 'private-config.tar.gz'],
  kitchenowl: ['sqlite-archive', 'database.db', 'files-and-private.tar.gz'],
  newsletters: ['sqlite-archive', 'kill-the-newsletter.db', 'files-and-private.tar.gz'],
  wishlist: ['sqlite-archive', 'prod.db', 'files-and-private.tar.gz'],
};
// Producer contracts without a separate verification.json. Do not treat
// an internally consistent subset of a dump and its files as a complete set.
const offline = ['data.tar.gz','config-private.tar.gz'];
const mail = ['database.dump','files-and-private.tar.gz','RESTORE-VERIFIED.json'];
const nativeMembers = {
  calendar:['state.tar.gz','private-config.tar.gz'],
  gathio:['postgres-data.tar.gz','postgres.dump','images.tar.gz','config-private.tar.gz'],
  razzia:['config-private.tar.gz','deployment.tar.gz'],
  opengist:offline, linkding:offline, bytestash:offline,
  vikunja:['native-dump.zip','config-private.tar.gz'],
  trip:['trip-state.tar.gz'], chhoto:['urls.sqlite'],
  projects:['projects.dump','uploads-and-private.tar.gz'],
  records:['bookplate.dump','saved-work-and-config.tar.gz'],
  donetick:['donetick.db','files-and-private.tar.gz','RESTORE-VERIFIED.json'],
  beaverhabits:['habits.db','files-and-private.tar.gz','RESTORE-VERIFIED.json'],
  addy:mail, simplelogin:mail,
};
const sidecars = ['habits.db-wal','habits.db-shm','habits.db-journal'];
export function requiredPayload(id,name) {
  if (id==='beaverhabits' && sidecars.includes(name)) return false;
  return Object.hasOwn(scopes,id) || Object.hasOwn(nativeMembers,id) || ['core','weekly'].includes(id);
}

// This installation runs all three SQLite services. Dropping one from the
// approved set requires a policy decision, even if its volume disappears.
export function checkMembers(id, names) {
  if (id==='family-chess' && (!names.length || names.some(name=>!name.startsWith('private/'))))
    throw Error('Snapshot includes excluded temporary content');
  const required = Object.hasOwn(scopes,id) ? scopes[id].slice(1) : nativeMembers[id];
  if (!required) return;
  const allowed = new Set(required);
  if (id==='beaverhabits') for (const name of sidecars) allowed.add(name);
  if (id === 'community') allowed.add('binternet-onion-identity.tar.gz');
  if (new Set(names).size !== names.length || names.some(name => !allowed.has(name)) ||
      required.some(name => !names.includes(name))) throw Error('unexpected-membership');
}

export function timestamp(name) {
  const match = /^(?:[a-z]+-)?(\d{4})-?(\d\d)-?(\d\d)[T-](\d\d)-?(\d\d)-?(\d\d)(?:-(\d{3}))?Z?$/.exec(name);
  if (!match) return NaN;
  const [,y,m,d,h,i,s,ms='000'] = match;
  const text = y+'-'+m+'-'+d+'T'+h+':'+i+':'+s+'.'+ms+'Z';
  const date = Date.parse(text);
  return Number.isFinite(date) && new Date(date).toISOString() === text ? date : NaN;
}

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export function atomicJSON(file, value) {
  const tmp = file + '.' + randomUUID();
  writeFileSync(tmp, JSON.stringify(value) + '\n', { mode:0o600, flag:'wx', flush:true });
  renameSync(tmp, file);
}

export function evidence(id, path, digest, checkedAt = new Date().toISOString()) {
  return { source:id, generation:basename(path), manifest:digest, verifier:1, scope:scopes[id][0],
    result:'passed', checkedAt };
}

// Take the manifest identity BEFORE running a verifier. Never renew a receipt
// for different bytes, a partial verifier or a downloaded rehearsal.
export function beginVerification(id, path) {
  const hash = () => sha(readFileSync(join(path, 'SHA256SUMS')));
  const digest = hash();
  return () => {
    if (hash() !== digest) throw Error('changed-verification-input');
    if (!path.includes('/reports/')) atomicJSON(join(path, receipt), evidence(id, path, digest));
  };
}

export function completion(spec, dir, manifest, entries, now) {
  const { id } = spec;
  if (['core','weekly'].includes(id) && spec.marker==='SHA256SUMS') {
    const required=['files/configuration.tar.gz','files/freshrss-data.tar.gz','postgres/freshrss.dump'];
    if (JSON.stringify(entries.map(([name])=>name).sort())!==JSON.stringify(required))
      throw Error('unexpected-core-content');
  }
  if (id==='pack'||id==='wallabag') checkGeneration(dir,entries.map(([name])=>name),id==='wallabag');
  checkMembers(id, entries.map(([name]) => name));
  if (!Object.hasOwn(scopes,id)) return [];
  const file = join(dir,receipt);
  const st = lstatSync(file);
  if (!st.isFile() || st.uid !== process.getuid() || (st.mode & 0o077) || st.nlink!==1 || st.size>4096)
    throw Error('unsafe-receipt');
  const actual = JSON.parse(readFileSync(file,'utf8'));
  const time = Date.parse(actual.checkedAt);
  const expected = evidence(id,dir,sha(manifest),actual.checkedAt);
  if (!Number.isFinite(time) || time>now || new Date(time).toISOString()!==actual.checkedAt ||
      !(time>=timestamp(basename(dir))) || time+1<lstatSync(join(dir,spec.marker)).mtimeMs ||
      Object.entries(expected).some(([k,v])=>actual[k]!==v))
    throw Error('invalid-verification-receipt');
  return [file];
}

// All producers take shared directory locks. An exclusive open description
// remains locked in this parent after the short-lived flock helper exits.
export function inventoryLock(path) {
  const fd = openSync(path, constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { execFileSync('flock',['-xn','3'], {stdio:['ignore','ignore','pipe',fd]}); }
  catch { closeSync(fd); throw Error('inventory-busy'); }
  return () => closeSync(fd);
}
