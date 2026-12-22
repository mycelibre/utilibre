# Deletion and recovery

## Active rotation for VM 144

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
   Held generations remain protected and produce a nonzero exit even when
   other generations expire. Inspect the result before enabling the timer.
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
4. To suspend further rotation disable the new timer and remove the age
   opt-in from the upload unit, then reload systemd. The previous count-based
   policy remains. Expired generations cannot be recovered by disabling a timer.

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
