# Utilibre maintenance, 16 December 2026

Times are UTC. The portal release used source commit
`2ef3d29516a0afd46eb346ca2d2842bfde7fecae`. Keep the private receipts under
`/var/lib/utilibre-maintenance/maintenance-20261216-d9ed9090` on the host.
They include deployment details and retained replay inputs. Do not publish
the directory or include it in disposable build cleanup.

## Availability and recovery

- The outside Kuma 2.5.12 importer reused 95 monitors and added LiveCodes,
  Utilibre Vector, the MicroStudio editor and the MicroStudio preview bundle.
  No monitors were missing or paused. Priviblur already had a monitor.
  Cloudflare challenged the outside VM. The verified exception covers just
  that VM, host, HTTPS method and two exact paths with no query, as described
  in the [outside monitoring instructions](../../deployment/community/external-kuma/README.md).
  At both 00:21 and 00:56 all 99 latest heartbeats were up. At 00:56 the
  oldest was less than ten minutes old. The host had 181 containers running,
  all 95 configured health checks passing and no containers restarting.
  An HTTP or TCP check cannot establish that every feature or upstream
  provider works.
- An independent APT upgrade restarted Docker at 00:13. CryptPad 2026.10.1
  could no longer start because its bind-mounted application directory lacked
  `node_modules`. The cause of the missing directory is unknown. A separate
  install with `npm ci --ignore-scripts --no-audit --no-fund` used the existing
  lockfile and vendored input. All 317 installed package versions matched.
  The remaining 24 optional entries were for other platforms. An isolated
  instance with empty storage and networking disabled passed startup checks.
  Under the package release lock, the package and lock hashes were rechecked
  and only the missing directory was restored. Docker's retry recovered the
  service at 00:17. The home, Pad, Sheet and configuration routes returned
  HTTP 200. No user state or CryptPad configuration changed.
- The scheduled monitor now checks the installed server version against the
  lockfile and reads both startup modules while CryptPad is enabled. Preserve
  runtime dependencies in bind mounts during disk cleanup. See
  `cryptpad-recovery.json`. The host still requests a D-Bus reboot. Schedule
  a separate maintenance window with console access and backups paused.

## Portal release

The public [English](https://utilibre.org/en/software) and
[Spanish](https://utilibre.org/es/software) software lists now reflect Gathio
1.6.7-p2, Chitchatter 7fe1aa1-p1, Wishlist 0.70.0-p4, Unfurl 2026.11.24-p1
and internal Kuma 2.5.13-slim. The external Kuma deployment is independent.
The release changed catalogue metadata and legal notices. The runtime
configuration stayed the same and all 130 packaged files were checked.
The 206-location sitemap was unchanged. Only the portal was recreated.
All 180 other container identities stayed the same during this release.

See `portal-content.json`, `portal-staging.json` and `portal-release.json`.
The deployed image ID is
`sha256:5a17dc7ebf2e214bc6e1c4487eb51262312d454f121ea0eda287266ae138a9b6`.
For an authorized rollback verify the predecessor
`utilibre-portal:graphite-20261206` still has ID
`sha256:00b1bb44b0ed17a046aded3765ae526e74059243cc7a056d2c19e207ffb9d52d`.
Under the existing package lock, use the same portal-only release procedure
with just the previous `PORTAL_IMAGE` value, no dependency rebuild or pull.
Recheck both languages, health and sitemap. There was no data migration.

## Review deadlines

The queue snapshot from 15 December at 10:23:29 predates the host upgrades
and the Gathio, GotHub and portal replacements. The strict validator counted
13,977 records, with 9,695 mitigated, 4,282 assessed as unaffected and zero
marked for review. These are historical decisions. No new scan or automatic
extension was performed. The validator now reports UTC deadlines and counts
by original severity, and rejects a decision at the instant it expires.

| Expiry in UTC | Decisions | Critical | High | Changed package or image | Changed Debian evidence |
| --- | ---: | ---: | ---: | ---: | ---: |
| 18 Dec | 1,382 | 28 | 532 | 133 | 0 |
| 19 Dec | 7,381 | 7 | 677 | 76 | 38 |
| 21 Dec | 1,165 | 4 | 159 | 6 | 0 |
| 22 Dec | 64 | 2 | 62 | 0 | 0 |
| Total | 9,992 | 41 | 1,430 | 215 | 38 |

Of the expiring decisions, 9,777 still matched the checked evidence
(7,076 image and role bindings, 2,184 package versions, 475 kernel bindings,
27 lock hashes and 15 Grist runtime bindings). Prior identities for 214 host
package records and one Gathio record had changed. The separate comparison
of [Debian tracker](https://security-tracker.debian.org/tracker/) records
found 4,587 unchanged, 38 with different evidence including metadata and
5,367 outside that comparison. These columns describe the same population.
Changed metadata alone does not establish a new issue.

Use `after/renewal-evidence.json` and `queue-summary.txt` privately. Match the
next scheduled report to current packages and images before reviewing stale
decisions. Work in deadline order, beginning with changed bindings and
critical and high records. Matching inputs alone cannot renew a disposition.
The [review policy](../../deployment/maintenance/assessment-policy.v1.json)
requires scoped human review. Keep the existing expiry until it is complete.

## Repair replay and tests

The [offline workflow](../maintenance-replay.md) verified 108 exact Git patch
replays, 18 additional archive or vendor recipes covering 23 patches, three
strict recipes and 14 isolated regression adapters. Across the 213 tracked
patches, 80 still need exact replay inputs or integration and two are
superseded. Their hashes, reasons and references remain in
[the supplemental ledger](../../deployment/maintenance/source-replay-extra.v1.json).
Pending and superseded entries grant no replay or deployment permission.

The ledger now records the matching CryptPad and Structables inputs, adds
Wikimore, Freetar, MicroStudio and two ordered Gathio steps, and avoids a
duplicate historical GotHub dependency step. The Kittygram patch now
declares new files and the correct hunk extent for exact reversal. Its
replayed grid matched the installed file. Historical source replay cannot
attest the current GotHub image. The Compose invariant and adapter hashes
were refreshed after checking their inputs.

The private `final-repairs/repair-audit.{json,md}` reports 349 overlapping
inventory rows, 96 with recipes captured and replay verified. Zero rows
met the full behavioral, security or approval gates in that audit. No native
image checks or new security assessment ran in the offline workflow. A
second network-isolated run using the retained helper and inputs produced
the same JSON report except for `completedAt` under `repeat-repairs/`.
This verifies repeatable decisions. Build byte reproducibility remains
untested.

| Separate verification | Result |
| --- | --- |
| Repository checks | 1,043 passed, 2 skipped. The host-only suite was excluded. |
| Compose validation | 76 files, 211 services, 13 warnings, 0 errors |
| Python repair tests | 36 passed |
| Portal | Policy, lint and type checks passed, 129 unit and 26 SEO checks passed |
| Portal Chromium workflows | 102 passed across desktop and emulated mobile, including navigation without JavaScript against the HTML server |

## Upstream candidates

The 15 December 18:04 update report listed 45 review-only candidates.
Of 13 selected for patch checks, nine conflicted (Candlr, Donetick, Moocup,
Chhoto, Gathio, Calino, DeGoog, Reactive Resume and Yopass). Beaver Habit
Tracker required an offset and was rejected. NewTon and KitchenOwl inputs
were unavailable within the download bound. The remaining 32 had no new
patch test. See `upstream-preflight.json`. No bulk update was authorized by
these checks.

[CryptPad 2026.10.2](https://github.com/cryptpad/cryptpad/releases/tag/2026.10.2)
at `f48b74b81d5b43aa396c6a0d6bee008e0985fb2a` took the existing patch,
but the resulting lock lowered CKEditor, minimatch and ws. A separate
proposal retained 4.25.2, 11.0.10 and 8.23.1 respectively and used
cryptpad-server 1.0.8. Reversal and reapplication returned tree
`494f085c3381e703f719c2bdbd0ccc15885be8a1`. The offline dependency check,
nine routes, two independent Office editors, Undo, DOCX content and reload
passed using synthetic data. No third-party browser requests were observed.

The fixture reused the installed static components, Office and most modules.
Before a release, rebuild from clean inputs, verify migration and restore on
synthetic existing accounts, test eviction, review the final artifact and
prepare the matching source offer. The two patches and lock are held in
`cryptpad-proposal/` for review only. The live version remains 2026.10.1.
