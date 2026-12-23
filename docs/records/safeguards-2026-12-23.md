# Maintenance handoff · 23 December 2026

The proposed integration branch is `review/safeguards-20261223`. Its base
`6d4fb185707518772704165e44bd52b0a1f9a64e` already contained a local
Select preview above `0c2fe378d182571a03d61d71236f6d756e204f5a`. Main
`e047f2bff626ece25dc757d8b9b88e124fe8b210` was a comparison point only.
Neither companion review file was present. A separate worktree kept jobs
using the application checkout on their original code. No rollout occurred.

## Findings and scope

“Verified locally” means the stated fixture passed. “Partial” means at least
one requested layer is outstanding. Hosted CI and running services are
unverified throughout. Counts below describe the selected source revision.

| ID | Before | Change, evidence and remaining dependency |
|---|---|---|
| F01 | No-argument creation attempted four historical removals in a disposable tree | Verified locally. `backup.sh` and the service command attempted zero. `backup-policy.test.mjs` exercises interruption and a contended lock. `completion.test.mjs` rotates 10 to 7 daily and 10 to 4 weekly links, then replans. Supervise activation. |
| F02 | A manifest could appear before restore verification | Partial. `completion.mjs` and both selectors reject the four affected newest incomplete copies, replay and corruption. New receipts cover seven producers. Old generations remain holds. Other classes have native completion markers and checksums, with no universal per-generation functional restore claim. No remote upload. |
| F03 | A checksummed archive containing only an unrelated file passed the files rehearsal | Partial. `recover.py` rejects that case. `recovery.test.mjs` exercises four rename failures, post-cutover failure and success. `restore-drills.test.mjs` exercised three SQLite producers, deleted files, controls and permissions against clean targets. `test-postgres-drill.py` restored a real synthetic dump on PostgreSQL 17.12 in 1.32 s including checks and reconciliation. Native browser, off-site and VM drills remain separate. |
| F04 | 107 of 111 probe declarations accepted | Verified locally. `portal-status.test.mjs` renders Compose and checks independent identities including TeXlyre, Wikimore, Freetar and Structables. 111 accepted, 111 with full synthetic enablement, 110 after one exclusion, four with Compose defaults. No inference about public uptime. |
| F05 | Slow sweeps could exceed 30 seconds. Stale rows looked current | Verified locally. Six coalesced workers, 1,050 ms per target, 22 s sweep and 26 s client guard. `status-recovery.spec.ts` exercises success, 503, timeout and recovery in both languages. Missing observations are unknown. Validate slow-service rates before activation. |
| F06 | A second incident could inherit the first reminder time. Missing timers invisible | Verified locally. `report-health.mjs`, `monitor-alerts.mjs` and `incidents.test.mjs` cover separate confirmation, cooldown, delivery failure, restart, recovery and 22 required jobs. Fake disk mail at minute 0 and backup mail at minute 70 after observations at 65 and 70. Check real timers and independent expiry reports privately. |
| F07 | EN first/top three/empty 7/9/1, ES 6/7/3 | Verified locally. `discovery.ts`, `task-finder.ts` and `task-ranks.test.ts` give 10/10/0 for each language. Frozen synthetic queries, no visitor data. Keyboard, mobile and SSR navigation exercised in Chromium. |
| F08 | Renaming from a stale tab could discard a pin | Partial. `toolkits.ts` serializes writers with Web Locks and detects conflicting state. `toolkits.spec.ts` and unit tests cover both save orders, simultaneous additions, stale removal, reorder, import and reset, shared preview with concurrent start selection, storage refusal and quota errors. A local replacement counter stops stale overwrites even after identical pins are recreated. It contains no collection contents or visitor identifier. No blanket guarantee across private modes, all edit interleavings or unsupported browser engines. |
| F09a/b | Drafts entered history on a timer. Some entry points omitted cautions | Verified locally. `pages.ts` separates drafts from submitted URLs. `selection.ts` supplies EN/ES ntfy and WBO cautions. `live-catalog-search.spec.ts` and `collections.spec.ts` check navigation and warnings. |
| F09c | Repeated chunk failure could loop on blocked storage | Verified locally. `main.ts` requires a persisted retry guard or offers manual recovery. `navigation-recovery.test.ts` reloads modules through repeated failures, blocked access and recovery. |
| F10 | Both large engines started without a file | Partial. Isolated VERT build and conversions passed. `vert-engine.test.mjs` covers coalescing and retry. Final image, published source and public behavior pending. |
| F11 | Maintenance branch missing from workflows and auxiliary tests missed | Partial. Three read-only workflows, `ci-contract.test.mjs`, `scripts/additional-tests.json` and production Playwright fixtures. Hosted results and scheduled Firefox/WebKit pending. |
| F12 | Inputs and runtime evidence could be conflated. Released parents bypassed validation | Partial. `release-evidence.test.mjs`, `sqlite-final/shared_plan.py` and `kuma-runtime.test.mjs` guard distinct stages and parent identities. See builds below. Exact release images and new scans pending. |
| F13 | Different catalog counts, obsolete off-site statement and four guide mismatches | Partial. `service-policy.ts` and `service-policy.test.mjs` check policy, probes, documentation and export drift. Bookplate and Candlr share `frontend-stage.mjs` and produced equivalent staged diffs. Four native export exercises still needed. |

### Inventory and export gate

125 records map to 118 providers. There are six OmniTools shortcuts and
one additional Redlib entry. The 111-probe checklist excludes MicroStudio
(withheld), BreezeWiki and Rimgo (withdrawn), LibreMDb (maintenance),
Whisper Web (pilot) and two bundled tools, OpenTimestamps and C2PA.
Keep the withdrawn source offers. Neither a checklist entry nor a
successful HTTP response proves a usable workflow. Preserve degraded
labels, guest paths and existing sign-in. The general admission pause
continues through 21 January 2027 at 23:35:34 UTC. Account-only admissions
have a separate restriction.

| Guide | Last tested | Selected version to exercise |
|---|---|---|
| FreshRSS | 1.29.1 | 1.30.4 |
| Penpot | 2.18.3 | 2.19.5 |
| CryptPad | 2026.9.0 | 2026.10.1 |
| Wakapi | 2.18.1 | 2.18.2 |

Use empty isolated installations and two fictional principals. Test a
feed and tagged article, a design with an image, a shared pad and an
attachment, and a coding session with a distinct project respectively.
Export by the documented UI, reopen in a clean profile or native importer,
compare records and metadata, record absent attachments and sharing rights,
revoke access and delete the test item. Confirm the downloaded copy remains
independent. If native reimport is unsupported inspect the export and
document the limitation. Update both guide variants, date and reviewed
version together only when the evidence matches. Preserve pending flags
on any mismatch.

## VERT

The isolated baseline served 159,287,387 response-body bytes before file
choice. The December 22 record measured 159,287,376. Two 52,892,061-byte
Pandoc responses and a 32,232,419-byte FFmpeg response accounted for the
bulk of both. The pinned source was `c7b9f3921d6f8722c1dc1515799b461622777068`.
The candidate used Bun 1.3.10, frozen dependencies, pinned FFmpeg core
0.12.10 and two checked inlang inputs. The build had no external route.

| Candidate exercise in EN and ES | Local HTTP response bytes | Page transfer / decoded bytes |
|---|---:|---:|
| Cold open | 21,156,439 | 21,159,300 / 21,150,900 |
| Cold through JPEG to PNG | 21,381,474 | 21,385,235 / 21,375,935 |
| Warm through JPEG to PNG | 14,833,997 | 0 / 21,375,935 |

The server counts include worker requests outside page resource timing.
Warm page transfer zero does not mean zero network traffic. Neither image
run requested either engine. Decoded PNG was 1,200 × 800 and the sampled
mean absolute channel difference was zero. In the same session Markdown
to DOCX fetched Pandoc once and WAV to MP3 fetched FFmpeg once. The harness
checked document content and media output. No unexpected HTTP requests.
Guard the 22/76/55 MB image/document/media budgets with
`node deployment/toolbox/check-vert-build.mjs "$build"` on the isolated
output. Recheck the service worker and packaged WASM against the build.
Compare modified sources to a fresh application of `patch-vert-copy.mjs`.
Include the exact source, patches, Dockerfile, lock, input hashes and licenses
in the downloadable offer. Keep the prior measured public estimate until
the selected image is verified.

## Release evidence

Use private, operator-reviewed JSON arrays in `/var/lib/utilibre-maintenance`.
`release-targets.json` describes every proposed target by stable `id`, full
`commit`, SHA-256 digests of `inputs`, `patches` and corresponding `source`,
distinct immutable `candidate` and `rollback` image IDs, and a `scopes` list.
Include `task` and every applicable `sign-in`, `restore`, `upgrade`,
`rollback`, `kuma-runtime` and `edge` check. Compare the inventory with the
approved release list first. An omitted service cannot be assessed.

`release-evidence.json` contains one current receipt per ID and stage.
Use `binding(target)` from `deployment/maintenance/release-evidence.mjs`.
Require the correct `image`, `binding`, `stage`, `status`, SHA-256 `report`,
and UTC ISO `at` and `expires` with milliseconds. Archive old receipts
privately. Only issue a passing receipt after inspecting the referenced
report. Sequence `built`, all isolated scopes, `released` with matching
`running`, then `edge` when applicable and `scan`. Bind scan coverage
`complete` to `inventory` equal to the approved inputs digest, `running`,
and the exact `database` digest and `databaseAt` (within 36 hours).
The weekly digest reports aggregate stages and pending checks. It does
not authenticate the operator, issue receipts or alter findings.

### Reconciliation

The December 22 ledger records 23 releases. All 17 named corresponding
source archives checked locally matched their hashes, including 14 semver
layers. Six records lacked a named archive in that field. Keep the dated
release evidence and the separate ntfy change `b42c465` distinct from
these new builds. No current production verification or replacement scan
was performed. Historical release records do not close current findings.

| Candidate | Isolated evidence | Outstanding |
|---|---|---|
| Markmap | Production build and domutils compatibility checks | Image replay |
| Candlr | Complete Astro build on Node 22.23.4, 14 tests passed | Pinned builder image digest and full service drill |
| Grist | Five vendor archives checked. Retrieved source digest differed from the reviewed pin and staging stopped | Obtain the exact reviewed archive or independently review a new source pin. Do not waive the mismatch |
| Actual | Reviewed dependency tree, Axios 1.21.1 checks | Approved base image and full application |
| Rallly | Frozen workspace, generated Prisma client, typecheck, Next build and two callback/provider checks | End-to-end identity and image lifecycle |
| Reactive Resume | Workspace and pruned install, web/server builds. Synthetic database-backed OAuth suite initially 32/33. Hash-guarded provider exception handling restored 33/33 | Final image and external identity integration |
| Bookplate | Complete build, 82 unit and 30 API checks with isolated PostgreSQL and Mailpit | Final image and real provider-independent rollback |

These exercises used isolated source trees, including domutils 4.1.2 and
its shared checked adapter where applicable, the reviewed Axios 1.x,
es-toolkit 1.53.1 and Better Auth 1.7.31 inputs. Preserve higher approved
versions. Report inventory completeness first, then raw matches, current
review decisions, open findings, deadlines and available fixes. The private
running-image queue was outside this exercise. No conclusion of zero issues
is supported.

## Local verification

Linux, Node 24.22.3, Python 3.13, PyYAML, Compose, Restic, local loopback
and a private disk-backed worktree were used. Tests had no public network,
production credentials, mail delivery or Docker daemon. Use one heavy
build at a time with at least 8 GiB still available. Provision dependencies
and the matching browser separately. Use an ordinary disposable worker with
a unique private disk-backed `TMPDIR` and explicit cache directories.
Start in the candidate checkout with no real environment files.

```sh
node scripts/run-tests.mjs --list
node --test deployment/community/tests/portal-status.test.mjs scripts/tests/admission-freeze.test.mjs \
  deployment/utilibre/tests/backup-policy.test.mjs deployment/utilibre/tests/recovery.test.mjs \
  deployment/storagebox/*.test.mjs deployment/maintenance/kuma-runtime.test.mjs \
  deployment/maintenance/security-review.test.mjs deployment/maintenance/release-evidence.test.mjs \
  deployment/maintenance/incidents.test.mjs
python3 -IB -m unittest discover -s deployment/maintenance/priorities
python3 -IB -m unittest discover -s deployment/maintenance/shadow-20261216
python3 -IB -m unittest discover -s deployment/maintenance/sqlite-final
python3 -IB -m unittest discover -s deployment/maintenance/runtime-20261222
python3 -IB scripts/tests/search-console-windows.test.py
python3 -IB scripts/tests/repair-archives.test.py ArchiveTests.test_every_tracked_patch_has_one_reviewed_disposition
python3 -IB scripts/tests/keyoxide-notices.test.py
PATH="$(pg_config --bindir):$PATH" python3 -IB deployment/utilibre/tests/test-postgres-drill.py
npm run check
python3 scripts/check-reuse.py
git diff --check 6d4fb18..HEAD
cd portal
unset E2E_BASE_URL
npm ci --ignore-scripts --no-audit --no-fund
npm run test:foss-policy
npm run lint
npm run typecheck
npm run test:coverage
CI=1 npm run test:e2e -- --workers=3 --retries=0
```

- Targeted Node suite 56/56 including local encrypted Restic. Root checks
  passed with 1,183 Node tests passed and two skips for unavailable cached
  primary inputs. Nine environment-bound suites excluded. The 62 ancillary
  entries include eight offline, 15 separate CI, 33 host-review, five
  container and one live. Seven offline Python entry points ran by default.
  Private production queue validation skipped because the queue was absent.
  In a disposable checkout the unmodified probe and ranking fixtures passed.
  Removing Wikimore from Compose then failed both declaration and rendered
  approval checks. Substituting the QR route for the Spanish merge route
  failed the Spanish task test. Neither mutation entered the candidate.
- Python priorities 14/14, shadow 15/15, SQLite final 22/22 after correcting
  two parent-check failures, runtime 16/16, search reporting 13/13, tracked
  archive case 1/1 and notices 4/4. PostgreSQL used an ordinary user and
  private Unix socket. Select individual SQLite drills using
  `node --test --test-name-pattern=kitchenowl deployment/storagebox/restore-drills.test.mjs`,
  replacing the pattern with `newsletters` or `wishlist`.
- Portal policy, lint and types passed. 26 Node checks and 218 Vitest tests
  passed. Instrumented portal statements 3,775/3,869 (97.57%), branches
  2,756/2,886 (95.49%). Both thresholds stay at 95%. Chromium passed 154/154
  with retries disabled across desktop and emulated mobile. This excludes
  physical device claims, the server and hosted application code.
- Unit file validation used `systemd-analyze verify --root` on 24 repository
  definitions and available companion timers in a disposable filesystem
  with stub executables. This checks structure only. FSFE REUSE reported\n  licensing and copyright for all 5,170 scanned files. ShellCheck and Ruff
  fatal-error checks covered changed shell and Python files.
- Reproduce builds only in isolated, pinned source workspaces. In Candlr's
  staged frontend use Node 22, `npm ci --engine-strict --ignore-scripts --no-audit --no-fund`,
  `npm run build` and `npm test`. In the built Rallly workspace run
  `node --test "$repo/deployment/maintenance/node-runtime-20261207/rallly/check-build.mjs"`.
  In the prepared Resume workspace use `pnpm turbo run build --filter=web --filter=server --force --concurrency=1`.
  Against a migrated, disposable PostgreSQL only, in `apps/server` run
  `node_modules/.bin/vitest run src/http/auth.test.ts src/mcp/auth.test.ts src/http/oauth-flow.integration.test.ts --maxWorkers=1`.
  Keep fixture accounts, logs, database handles and mail sink local.

## Operator sequence

These are future gates. Production commands, any remote operation, retention
change, restart and notification require separate authority. Never run this
document as a shell script. Keep reports and all restored content private.

1. **Identify the candidate.** Record `git rev-parse HEAD`, check
   `git status --short --branch` and inspect `git diff --stat 6d4fb18..HEAD`.
   Check the source offer, pinned patches, exact image digests, prior
   deployable tree, database compatibility and rollback capacity. Require
   all hosted results on the actual candidate, including the merge result
   when applicable. Stop for drift, pending checks or a release missing
   a recovery path. Never change a checkout under active timers.
2. **Check the host privately.** Use `free -g`, `df -h` and `df -i` on the
   application, staging and recovery mounts. Allow simultaneous old, new
   and rollback storage. Check `systemctl list-timers --all 'utilibre-*'`
   and `systemctl show "$unit" -p FragmentPath -p DropInPaths -p LoadState -p ActiveState -p UnitFileState -p Result`
   for each timer and service. Compare the effective command, root,
   sandbox, mounts and environment privately. File comparison here found
   20 differences among 26 candidate definitions, six matches and no
   matching same-name drop-in directories under `/etc/systemd/system`.
   Runtime and vendor overrides remain to be checked. For community backup
   retain the full `deployment/community/utilibre-community-backup.service`
   with `new-services-backup.py`. Do not overwrite it with the older narrow
   unit of the same name. Preserve deployment-specific restrictions.
3. **Stage protection before expiry.** After authorization, in a quiet
   window suspend the retention timer and coordinate upload and producer
   jobs. Wait for in-flight work to finish. Save the prior units and
   code privately. Stage the complete reviewed tree separately, install
   the four core scripts from [backups](../backups.md) together and the
   approved producer units with the common lock. Keep `--no-prune`.
   Verify the exact selected units with `systemd-analyze verify`, then
   `systemctl daemon-reload`. Resume creation. Inspect the first private
   producer reports. Verify independent replacements and old holds per
   [RETENTION](../../deployment/storagebox/RETENTION.md). Stop on legacy
   evidence or missing classes. Continue safe publication and escalate.
4. **Preview first.** From the selected checkout as the authorized operator
   run `node deployment/storagebox/backup-native.mjs` without flags.
   Expect `validated-dry-run` covering every approved source. Run
   `node deployment/storagebox/local-retention.mjs` with no flags. Review
   every class, hold, exception deadline and plan digest. No live removal
   follows a failed preview. Authorize remote upload and its bounded
   removal policy separately before running `utilibre-storagebox-backup.service`.
   Require a matched passed attempt and checked full upload less than
   36 hours old, at least two retained points and a representative recovery
   less than eight days old under the same policy. The recovery service
   uses a real fixture account and remote storage. It needs its own approval.
5. **Authorize exact rotation only.** Repeat the preview and obtain
   approval for its digest. Follow the [supervised command](../../deployment/storagebox/RETENTION.md#safe-activation-and-monitoring).
   Abort on any change. Repeat the preview and inspect the private
   `retention.json` evidence and expected next schedule. Enable recurring
   expiry only after approval. On trouble suspend that timer, protect
   the last good copies, and suspend combined remote expiry/upload if
   necessary with immediate escalation of the upload gap. Never reinstall
   legacy pruning or interrupt a running unlink. Deletions cannot be undone.
6. **Exercise recovery on a separate target.** Use new host and instance
   identities, private disk, pinned images and no public ingress, sync,
   mail, inherited agents or running timers. Allow only the approved storage
   connection for an authorized sample. Provision trusted last-success
   evidence independently, restricted read credentials and the required
   report directory, with room for all bytes, extraction and at least
   5 GiB spare. Run `node deployment/storagebox/verify-download.mjs` only
   with download authority. Expect a verified selection, downloaded file
   hashes and isolated identity restore. It removes its temporary downloads.
   For a separately authorized whole-VM drill restore the exact approved
   snapshot to a disconnected clone, replace machine and network identities,
   recreate excluded temporary mounts empty and preserve the original VM.
   Record elapsed time, latest snapshot and oldest component, tests passed
   and limitations. Byte checks do not prove an application or VM restore.
7. **Reconcile before access.** In the isolated stack use
   `./scripts/restore.sh "$snapshot" freshrss --rehearsal`. The files-only
   rehearsal cannot approve cutover. Only after a matching pair, separate
   authority and isolation use the same command with `--live`. Keep the
   application stopped. On any failure inspect the paired rollback.
   If a completed cutover must be reversed, keep writes stopped, confirm
   the same unique suffix and no active database clients, rename the
   candidate database and data directory to fresh quarantine names, then
   rename both `freshrss_pre_SUFFIX` originals back to `freshrss`. Use
   `ALTER DATABASE` from the maintenance database and same-filesystem
   renames. Never overwrite an existing target. For a partially reversed
   operation first establish which names actually exist. Any ambiguity
   keeps the service offline. Require the authoritative deletion and
   revocation journal, reapply removals and revoked access, verify owners,
   surviving control, deleted item, attachments, session revocation and
   login on a closed network. Missing evidence keeps access closed.
8. **Validate monitoring and release separately.** Check the complete
   job inventory, cold and stale probe paths, independent Kuma IDs and
   delivery state with mocked SMTP before enabling the candidate monitor.
   Revert to the saved monitor and compatible state on false recovery,
   delivery loss or a burst. Preserve outstanding acknowledgments for
   review. For each authorized application exercise prior → candidate →
   prior → candidate on a disposable copy. Reopen candidate-written
   fixtures on rollback only when compatible. Otherwise restore a paired
   pre-upgrade copy with access isolated. Verify login, callback, session,
   logout, recovery, task, export and source download as applicable. Stop
   on data drift, access regression, stale receipts or failed scans.
   Switch the portal and its hashed assets as a unit, retaining previous
   chunks. Roll back to the matching complete prior bundle on failure.
   Record public checks only under a separate edge budget. Verify the
   running image and repeat inventory and scan comparisons before closing
   any release item.
