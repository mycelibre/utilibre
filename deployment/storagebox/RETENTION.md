# Deletion and recovery

## Local expiry paused on 25 December 2026

Keep creating backups. Local automatic expiry is suspended. The schedules
below are targets and deleted content can remain in backups beyond those
limits. The timing of final removal is uncertain while a hold is open.

The read-only v3 preview on 25 December found 8 blocked classes out of
27. In seven classes, 102 generations lacked a verification receipt.
Vikunja had 14 generations with unsafe file metadata. These are separate
from the October exceptions. Check the producer user, file owner and mode,
hard links and expected manifest for each affected dump in private. Compare
with a new successful run. Do not change ownership recursively or trust a
receipt from another copy. Escalate unresolved holds within 24 hours.

Run both previews separately, with no arguments, in a quiet window.

```sh
flock -n /run/lock/utilibre-storagebox-job.lock node deployment/storagebox/backup-native.mjs
flock -n /run/lock/utilibre-storagebox-job.lock node deployment/storagebox/local-retention.mjs
```

A blocked class can have a nonzero hold count. A null count means that
inventory was unavailable. Investigate both before approval. The reason
counts expose only fixed categories. Use private diagnostics to resolve
other causes. No preview authorizes a deletion. Follow the [transition
steps](#transition-to-native-20261225-v3) and [approval procedure](#safe-activation-and-monitoring)
below. Recheck the effective timers before relying on any earlier record.

### Track the transition without running a job

After each producer cycle, run this summary from the reviewed checkout
as root during a quiet window. It reads local manifests, payloads and
receipts under the job and inventory locks. It cannot start a backup,
contact remote storage, issue a receipt or remove a generation.

```sh
flock -n -E 75 /run/lock/utilibre-storagebox-job.lock node deployment/storagebox/transition-status.mjs
```

Check each signal separately.

- `unselectable` lists native producers whose newest snapshot failed
  selection. Recheck the named producer and verifier before the next
  upload. One newly verified copy may clear this list for that source.
- `blockedClasses` reports the local planner's replacement checks,
  including the weekly set and standalone Wallabag archives. The count of
  classes differs from the native upload inventory. One good replacement
  cannot satisfy a two-copy rule.
- `holds` includes unresolved older generations even when a class now has
  sufficient replacements. Follow the individual review procedure below.
- `uploadAndRecovery` checks the current policy and both freshness gates.
  `matchingAttempt` checks whether the latest attempt matches the last
  successful selection. A previous success alone cannot clear a failed retry.
- `readbackStatus` concerns an independently retrieved selection. The local
  command cannot observe remote bytes and reports `unknown`. Even a passing
  metadata check leaves retrieval unverified. Older selections without file
  modes and sizes also leave that comparison unverified.

Exit 1 means at least one check remains blocked. Exit 2 means the review
could not finish. Exit 75 means the outer lock was busy. Retry after the
other job finishes. Even exit 0 only describes this observation. Obtain
fresh previews, review the exact plan and follow the activation procedure
separately. Never use this command as an expiry trigger.

## Recorded rotation on 22 December 2026

A successful deletion removes an item from the application according to that
application's own rules. A trash folder, Git history, other members' copies
and an administrator's archive may need separate action. A backup may still
contain a previous version. Deleting a backup cannot recall exported files,
messages, screenshots, recipient devices or copies on another provider.

On 22 December 2026 the supervised run removed 1,381 expired generations
(3,699,807,762 logical bytes). With operator approval, we verified two
newer recovery points per affected set and removed exactly seven
incomplete October generations from Family Chess, Donetick, SimpleLogin
and expanded (2,032,261 additional logical bytes). The extra Compose
configuration was preserved separately with a verified digest and
root-only permissions. Review that file separately by 29 December.
A subsequent dry run across all 27 classes counted 374 retained,
zero eligible and zero held. Inspect new holds daily and escalate
unresolved cases. The automatic job still refuses unfamiliar content.
The off-site preview protected all nine snapshots. Both timers are active.
Confirm the age policy in the next successful upload receipt.

These are operating targets for the bounded units. Installing code alone
does not activate them. The 22 December rehearsal found 25 native sources,
four weekly core copies and separate standalone Wallabag archives.

| Class | Limit and disposal |
| --- | --- |
| Core daily, including FreshRSS | Seven generations and a seven-day age ceiling |
| Core Sunday hard links | Four generations and a 28-day ceiling. Each link must expire. |
| Other native daily copies including identity, pack, configuration, records and calendar/community subgroups | 14 days per class. Old standalone encrypted Wallabag copies use 14 days once the current pack includes its database. |
| Native encrypted Storage Box snapshots | Seven daily and four weekly selections, overlapping, with an additional 28-day ceiling. Expire exact matching snapshot IDs after upload and checks. |
| Expiring shares and caches | No new application payload backup. Configuration follows the schedule above. Check historical exceptions separately. |
| One-off rollback copies and failed/incomplete jobs | Inventory at creation, restrict access, review in 24 hours, remove by day seven after confirming a replacement or explicitly record a dated exception and escalation. Never glob-delete. Existing exceptions need operator review. |
| Synthetic rehearsal data | Remove disposable data on exit. Existing successful weekly reports expire after 14 days. Review failed runs within 24 hours. |
| VM, provider snapshots and copies outside this guest | Request a maximum of 28 days from the host operator and verify the actual job, snapshot list and disk exclusions. This guest cannot enforce or confirm that limit. |
| Exports and recipient copies | The people controlling them decide how long to keep them. |

With daily successful runs, expect ordinary local copies to leave rotation
within 15 days, core daily within eight and core weekly within 29. Allow up
to **31 days** from removal of the last live copy for normal managed backup
recovery points. A native snapshot can be up to 36 hours old when uploaded,
then 28 days in Restic, plus the next daily run. These figures apply only
after activation and only when new backups no longer contain the record.
Failed jobs, unexpected files, holds or altered timestamps can extend the
window. Alert on every failed unit, investigate within 24 hours and record
the affected class, reason, owner and next review. Do not promise physical
erasure of deduplicated storage, logs, VM snapshots or independent copies.

## Transition to native-20261225-v3

The approved pack consists of the Forms dump, Forms files, CryptPad
archive, private configuration and Wallabag SQLite database. See
[`membership.mjs`](../pack/membership.mjs). Both selectors reject a
missing required member, unexpected file, unsafe link, invalid envelope
or checksum mismatch. The producer checks the newly created SQLite snapshot
before streaming a new native snapshot. Envelope shape and checksums
alone cannot prove decryption or application recovery.

Require two distinct, complete packs from the past 14 days, the newest
within 36 hours, before retiring a standalone Wallabag generation.
The plan binds replacement identities and fingerprints. Recheck them
before each removal. A decommission requires an explicit reviewed policy
change and separate disposition of historic standalone copies. Never
infer it from absence on disk. A v2 upload, recovery report or previous
expiry plan cannot authorize v3 rotation. Keep production of backups
running and obtain new successful evidence before enabling expiry.
The seven October exceptions above were a one-time operator decision.
They give no authority to discard another incomplete backup.

Core creation publishes only. Retain the unit's `--no-prune` argument as a
second safeguard across rollbacks. Do not roll back the producer to a
pruning version or install old units alongside it. Every other producer
must take the shared inventory lock before its own service lock. For
manual execution outside a unit use
`flock -s -w 90 -o /opt/utilibre/data/backups PROGRAM [ARGS...]`.
The core producer acquires its own shared lock. Upload and local expiry
take exclusive directory locks internally. Do not nest those locks.
Check for competing jobs and retry a lock failure in a quiet interval.

Use UTC generation names, newest first, with descending names for ties.
Each completed generation takes a slot even on the same day. Equal mtimes
do not decide order. Age considers the most recent name or modification
time. Hard links must be a matching daily and weekly pair. Removing one
link leaves the other. Missed runs never lower the two-replacement minimum.
Check for two unexpired generations by name, newest within 36 hours
(eight days for weekly). Investigate future clocks, late writes, missing
manifests, held generations and out-of-pattern folders separately.

A matching checksum proves payload integrity. For identity, expanded,
community, Spliit, KitchenOwl, Newsletters and Wishlist the final producer
verification also publishes a private `verification.json`. See
`completion.mjs` for the exact source, scope, version and required files.
The community manifest must cover Rallly, Pollaris and its files, FMD,
Kuma, Mumble, private configuration and the additional private archive.
Check the latter for Mumble configuration. The onion identity archive is
permitted when present. Vikunja requires a native dump and private
configuration together. Both selectors reject empty files in those two
sets, even with matching checksums. A missing volume is a recovery incident.
Do not reduce membership to make the next run pass.

The expanded verifier also requires the Actual account SQLite database
and the Wakapi archive control, including any associated transaction logs
needed to open them. It works in a new private sibling of the generation.
Keep the helper and its caller on the same revision. A valid account schema
does not prove a budget attachment or sign-in can be recovered.

Other selectors use terminal native manifests and the pack completion marker.
Neither evidence proves off-site recovery or authorizes expiry alone.
The upload must pass every selection, metadata and bounded retention check.
A pending attempt invalidates a previous upload for local expiry. An
independent representative recovery report is also required. Successful
local expiry has its own 27-class record in `retention.json`.

Before switching schedules follow the [operator sequence](../../docs/records/safeguards-2026-12-23.md#operator-sequence).
Treat every pre-receipt generation in the seven classes as held. Produce
new verified copies first. A new copy alone does not release an old hold.
Use a separately reviewed revalidation of the original bytes with the
complete source verifier or a separately approved disposition of the exact
held generation. Never handwrite or copy a receipt. Preserve original
evidence. Record owner, reason, size and next review within 24 hours.
At less than 60 GiB free or 5% free inodes suspend optional builds, check
growth and remaining backup capacity and escalate for storage immediately.
If verified backups cannot complete, escalate as a recovery incident. Never
clear a hold by deleting a directory to recover space.

## Safe activation and monitoring

1. Run the tests below, then run `node deployment/storagebox/local-retention.mjs`
   as root. No arguments means preview only. Inspect the aggregate counts and
   each exception. Missing or extra files, redirection and checksum problems
   are held. Names outside the native patterns are outside this job. Inventory
   manual copies separately. Reconcile results with the latest Storage Box
   receipt and the weekly recovery report. Obtain approval for the initial
   irreversible cleanup. For the supervised run pass the approved preview
   digest as a separate argument to `--apply` under the same lock as the timer.
   For example, with `reviewed` set to the approved digest, run
   `flock -n /run/lock/utilibre-storagebox-job.lock node deployment/storagebox/local-retention.mjs --apply "$reviewed"`.
   A mismatch stops the operation before deletion. Review a new preview if
   the selection changes. A blocked class stops all pruning at preflight.
   Any held generation blocks this local sweep. The result is nonzero. Inspect the result before enabling the timer.
2. Install the reviewed Storage Box service, retention service and timer
   from this directory into the host systemd unit directory. Verify them with
   `systemd-analyze verify` and reload the manager. The explicit environment
   setting opts the existing upload job into the age ceiling. Keep its timer.
   Enable the retention timer only after approval of recurring operation.
   Scheduled runs plan independently under the same safety checks. Its persistent setting can
   run a missed job immediately. No application restart is needed.
3. At 11:35 UTC plus jitter the local unit takes the upload lock. It requires a
   checked upload less than 36 hours old covering all sources and a passed
   weekly recovery less than eight days old. Each run first exercises fictional
   deletion and restore in a private local repository without a network.
   It validates checksums, requires recent replacements, replans before
   deletion and unlinks only inspected files inside recognized generations.
   Unknown files and partial generations are held and fail the run. Review
   service results even when some classes succeeded. Inspect the next upload
   receipt for the 28-day policy and compare the next local preview.
4. To suspend local expiry stop the retention timer and check for an active
   job. To suspend remote expiry also pause scheduled uploads under operator
   supervision and escalate the off-site gap immediately. Do not remove the
   bounded-policy setting or re-enable legacy count-only rotation. Never
   interrupt a running unlink or Restic prune. Stopping a timer cannot undo
   an earlier expiry.

Two folders containing the same Wallabag ciphertext count as one recovery
point. Each new producer run encrypts a fresh SQLite snapshot with randomized
encryption. Missing or duplicate evidence cannot authorize standalone expiry.
The planner checks membership, checksums and the envelope. Confirm decryption
and a native read in the separate authorized recovery drill.

## Verification gate for each service

Run `node --test deployment/storagebox/*.test.mjs` with a private disk-backed
TMPDIR and Restic installed. Test the service itself on an isolated instance
before enabling saved work and after changing its backup or deletion path.

1. Create a fictional record and a surviving control. Export a copy, take a
   native backup and verify that both records reopen in isolation.
2. Delete the record through the normal application. Empty trash where needed.
   Check the API, UI, attachments and shared links. Verify the control and the
   independent download still work. Take a second backup.
3. Restore each generation separately with public access, mail and background
   sync disabled. Demonstrate which copy can bring back the deleted record.
   Reapply intervening deletions and revocations from a restricted record of
   outstanding requests before reopening access. If that record is unavailable,
   keep the restore isolated and escalate to the operator.
4. Advance fixture time across expiry. Run preview, prune, then preview again.
   Confirm expired IDs fail to restore, retained copies still work and the
   control survives. Test corrupt and stale backups as well as a missed upload.
5. Record versions, dates, source class, result and limitations without any
   user content. The shared rehearsal exercises these storage boundaries.
   It does not certify every application, a full VM restore or media erasure.

## Replacement host exercise

Use an isolated target and fictional records. Assume loss of the original
machine, its disks, its keys and its local reports. Agree on the permitted
data age, interruption and backlog with the owner and an independent
observer before a separately authorized exercise. Keep the results private.

1. Start the loss clock before provisioning. Verify time, the independent
   copy and its selection digest, the source and pinned software, private
   configuration, permissions, certificates, decryption keys and identity
   records. Reconstruct the intended edge rules with ingress, mail, refresh,
   sync and external writes disabled. Stop if anything depends on the lost host.
2. Check each application's related files and database together. Compare
   their recovery point with independently retained history through loss.
   Apply withdrawals, deletions and revocations to the isolated copy. An old
   session or expired share must fail. PrivateBin needs an empty temporary
   store. Refuse a persistent fallback. Keep the mixed newsletter store
   isolated for a separate decision under its feed and message rules.
3. Record when a FreshRSS reader can first export the intended article with
   its feed and tag. Verify a second reader has a different item and cannot
   read the first. Deliberately change a relationship and require rejection.
4. Compare confirmed effects with acknowledged changes and outstanding
   offline work separately. Identify the fictional deleted items, expired
   shares and revoked links in the independent record before checking for
   their absence. For an interrupted run mark the exercise as resuming and
   match its checkpoint to the target, generation and history interval.
   Read the restored effects again. A prior receipt cannot fill a gap in
   the recovered copy. Count each change once for its owner.
   Verify that no message was sent and reconciliation
   finished. Missing witnesses, uncertain replies, unexpected
   effects, duplicate writes or conflicting history keep access closed.
5. Record the age at loss, time to usable export, time to reconciliation,
   remaining work and verified disposal separately. Preserve failures and
   the previous good copy. The exercise cannot authorize a cutover.

On failure, keep the target isolated and retain the prior generation and
history. Roll back only the changed verification code after review. Preserve
current access restrictions, accepted writes, holds and expiry decisions.
No snapshot rewind follows activation.
