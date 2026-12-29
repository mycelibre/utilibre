#!/usr/bin/env node
// Explicit bounded rehearsal of the most recent successful native snapshot copy.
import { sourceIds } from './backup-native.mjs';
import { policy, atomicJSON } from './completion.mjs';
import assert from 'node:assert/strict';
import { verifySelection, finishDrill } from './restore-selection.mjs';
import { readFile, mkdtemp, statfs, rm, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
process.umask(0o077);
if (process.getuid() !== 0) throw Error('Run with sudo');
const candidate = process.argv[2] === '--candidate-subaccount';
assert(process.argv.length <= 3 && (!process.argv[2] || candidate), 'Use verify-download.mjs [--candidate-subaccount]');
const status = JSON.parse(await readFile('/opt/utilibre/storagebox/private/last-success.json', 'utf8'));
assert.match(status.snapshot, /^[a-f0-9]{64}$/);
assert.match(status.report, /^\/opt\/utilibre\/reports\/storagebox-native-[A-Za-z0-9]+$/);
assert.equal(status.policy,policy);
assert.deepEqual(status.sourceIds,sourceIds);
assert.equal(status.status,'uploaded-and-metadata-checked');
assert.equal(status.scope,'native-app-snapshots');
assert.match(status.selectionHash,/^[a-f0-9]{64}$/);
assert(Number.isSafeInteger(status.bytes) && status.bytes>0);
const started=Date.now();
const disk = await statfs('/opt/utilibre');
assert(disk.bavail * disk.bsize > status.bytes + 5 * 1024 ** 3, 'Restore would cross the 5 GiB free-space floor');
const target = await mkdtemp('/opt/utilibre/reports/storagebox-restore-');
const wrapper = fileURLToPath(new URL('./restic.sh', import.meta.url));
const run = (program, args) => execFileSync(program, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1024 ** 2 });
let stage = 'download';
const removeDownload = async () => {
  // This invocation's private mkdtemp tree only. Never remove originals.
  await rm(join(target,'opt'), {recursive:true,force:true});
  assert.deepEqual(await readdir(target),[]);
};
try {
  const restoreArgs = ['restore', status.snapshot, '--quiet', '--target', target, '--verify'];
  if (candidate) {
    run('restic', ['--repo', 'sftp:utilibre-storagebox:.', '--password-file', '/opt/utilibre/storagebox/private/restic-password',
      '--no-cache', '--retry-lock', '1m', '--limit-upload', '4096', '--limit-download', '4096', '-o', 'sftp.connections=2',
      '-o', 'sftp.command=ssh -F /opt/utilibre/storagebox-admin/candidate-ssh_config utilibre-storagebox -s sftp', ...restoreArgs]);
  } else run('sh', [wrapper, ...restoreArgs]);
  stage = 'checksum comparison';
  const copy=await readFile(target+status.report+'/selection.json');
  const {plan,paths,metadataMatched}=await verifySelection(target,status,copy);
  const identity = plan.snapshots.find(snapshot => snapshot.id === 'identity');
  assert(identity);
  stage = 'isolated identity restore';
  run(process.execPath, [fileURLToPath(new URL('../identity/verify-backup.mjs', import.meta.url)), `${target}${identity.directory}`]);
  stage = 'temporary copy cleanup';
  const timing = await finishDrill(plan,started,removeDownload);
  const result = {
    ...timing, snapshot: status.snapshot, policy, selectionHash:status.selectionHash,
    downloadedFileChecksums: 'all matched', checkedFiles: paths.length, metadataMatched,
    sources: plan.snapshots.length, identityDatabaseRestore: 'passed in networkless disposable PostgreSQL',
    otherApplications: 'archive bytes verified; no fresh functional restore of every application',
    liveDataChanged: false,
    connection: candidate ? 'restricted subaccount candidate; active connection unchanged' : 'active backup connection',
  };
  atomicJSON(join(target,'result.json'),result);
  console.log(JSON.stringify({status:'passed',sources:result.sources,elapsedMs:result.elapsedMs}));
} catch {
  try { await removeDownload(); } catch { stage = 'temporary copy cleanup'; }
  atomicJSON(join(target,'result.json'), { date: new Date().toISOString(), status: 'failed', stage });
  console.error(`Off-host restore verification failed during ${stage}; no live data overwritten.`);
  process.exitCode = 1;
}
