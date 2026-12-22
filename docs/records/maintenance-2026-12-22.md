# December 22, 2026 maintenance

## Mumble

Revision `032ab3d` updates the Noble login and passwd packages to
`1:4.13+dfsg1-4ubuntu3.4`. The two high matches for CVE-2026-150246
disappeared in a comparison with the same advisory database. The live
cutover involved one container. The database backup was reopened with
the old and new builds in isolation. After replacement the schema was
unchanged and the authenticated encrypted UDP loopback passed.

The five established TCP connections were idle for at least 19 hours.
Four had exchanged no application data. No bytes were queued. The
optional `--count-sessions` flag on the existing Mumble check counted
zero other authenticated clients at synchronization, both before and
after replacement. This uses transient numeric session IDs, discards the
test session and keeps only a count. It follows the
[server's initial user roster](https://github.com/mumble-voip/mumble/blob/master/src/murmur/Messages.cpp#L436-L546).
Clients can include bots. The measurement cannot distinguish people,
attribute an earlier connection or establish that a server is always idle.

Two of three authorized live sessions were used. This is an active
check with a server login and a private echo of 20 ms of silence.
Keep it out of the default offline audit. Do not treat a zero count alone
as permission to interrupt service. For this release the connections
were checked for changes, data, idle time and queued work immediately
before replacement. The standing deployment guard was left in place.

## Offline scan and exact reviews

All 118 images, 109 declared inputs, the host and running kernel were
assessed. The advisory database was dated December 21 at 07:15 UTC.
The scan completed December 22 at 00:36 UTC.

| Queue | Critical | High | Medium | Low | Unknown | Total |
|---|---:|---:|---:|---:|---:|---:|
| Open before | 0 | 397 | 3,975 | 3,534 | 689 | 8,595 |
| Open after replacement | 0 | 395 | 4,011 | 3,534 | 689 | 8,629 |
| Open after review | 0 | 292 | 3,900 | 3,468 | 664 | 8,324 |
| Open with listed fix | 0 | 70 | 207 | 31 | 144 | 452 |

There are 15,504 raw records, down two. The 41 critical matches remain
visible with 31 mitigations and 10 exclusions. Replacing Mumble reopened
36 medium decisions. New evidence supported 26. The other ten remain open.
The separate review covered 305 open observations and all 36 high reviews
due December 22. These include previous repairs, absent components and
runtime mitigations. The ledger contains no new risk acceptances.

* The running Debian guest agent matched its package. Source evidence
  covered 16 corrections. The matching debug object ruled out 19 emulator
  component findings. Hypervisor software and the running kernel require
  separate assessments.
* [Penpot's package checks](../../deployment/maintenance/dhi-binary-attribution/README.md)
  matched 15 archives and separated 94 obsolete labels. All 94 independent
  installed-version records retained their prior state, including 77 open.
* Nine Gathio records were rechecked against GDAL package ownership,
  native fixes and an isolated raster round trip. The newer libgdal39
  package still has separate open entries.
* The RSSHub revision comparison used the retained, checksummed Git
  ancestry receipt. Current and immutable inventories matched all 4,378
  modules. The old local Git object cache was incomplete.
* The two sudo logging daemons were inactive. Internal Kuma had zero SQL
  Server monitors. Reassess before enabling those features. These three
  temporary mitigations expire December 24.

## Four staged images

The [SQLite replay procedure](../../deployment/maintenance/sqlite-final/README.md)
covers the three library variants and the Bookworm command-line package.
The measured library baselines matched 26 images serving 30 containers
and the host. A separate CLI baseline belongs to the Kuma image.
After finalizing the recipe two fresh Bookworm trials produced identical
library and CLI binaries and identical package archives. Each variant
passed the four-step fictional database and backup checks.

| Application | Original raw matches | Shadow and SQLite candidate | Isolated recovery evidence |
|---|---:|---:|---|
| Family Chess | 213 | 211 | Reopened a two-move game and checked its schema |
| Beaver Habit Tracker | 215 | 213 | Reopened a fictional administrator and checked the access boundary |
| TRIP | 216 | 214 | Reopened two fictional accounts after an isolated trip workflow |
| LiberaForms | 298 | 296 | Reopened a fictional PostgreSQL site with 15 tables and checked invitation-only mode |

Each isolated trial exercised the original, shadow-only, combined,
rollback and combined versions. The shadow layer removes two high
scanner matches per image. The SQLite layer changes only the reported
version on 31 continuing matches per image. Both SQLite advisories stay
open. No staged image was switched into production. Before release
check backup currency, startup work, exact image identity, fresh
assessment and the separately authorized local verification budget.
Do not start a migration as a side effect of a package refresh.

## Evidence

Under the private maintenance directory see `maintain-20261222-0005/`.
The fleet records are `before.json`, `after-raw.json`, `after-scan.json`
and `final-security-queue.json`. Inspect `shadow/mumble-receipt.json`,
`mumble-count.json`, `mumble-after.json`, `reviews.json`, `groups.json`,
`gdal-decisions.json`, `qga-matched.json`, `penpot-verified.json`,
`penpot-immutable.json`, `sqlite/scope.json`, `sqlite/receipt-*.json`
and `combined/<role>/verified-pair.json`. The production review gate
continues to fail while open findings remain.

## Four application updates and follow-up review

The previously staged builds went live at revision `1883339`. This was a
runtime security update. Upstream app versions stayed the same. The Debian
shadow package update removed two high scanner matches per image for
CVE-2026-150246. Four of those eight matches were already classified.
The rebuilt SQLite package contains both pinned FTS5 fixes. The scanner
continues to report the version, including CVE-2026-154739 and CVE-2026-154740.

| Application | Local HTTP before and after | SQLite processes observed | Recovery preparation |
|---|---|---:|---|
| Family Chess | 200 | 2 | Configuration and previous image. Game state is ephemeral |
| Beaver Habit Tracker | 307, redirect left unfollowed | 1 | SQLite backup, integrity and foreign-key checks |
| TRIP | 200 | 1 | SQLite backup, integrity and foreign-key checks |
| LiberaForms | 200 | 0 | Encrypted PostgreSQL dump with readable archive catalog and upload backup |

TRIP also made one local startup request after the listener opened. The
nine requests stayed within the approved per-service limits. There were
no public checks. No schema migration or restore ran. Rolling back an
image does not reverse database or file changes. The observer checked
the installed SQLite library on LiberaForms separately from the active
PostgreSQL database.

### Next candidates

13ft, Unfurl, Priviblur and BreezeWiki passed isolated application checks
and paired offline scans. They remain on their previous images. For
each candidate the 31 SQLite observations changed version only. The
application trials used local fixtures, including route registration
for Priviblur. They do not measure availability of third-party sites.
Obtain a separate live verification budget and refresh the paired
assessments before release.

### Review scope

The post-release review left raw matches in place. It checked the
reproduced SQLite package and in-memory mappings, Bookworm XML patches,
LiberaForms Expat providers, TRIP's vendored pip files, dpkg source
tooling and unchanged Debian packages. The GCC inventory check covers
only two binary packages when their measured contents match the reviewed
Debian split. C++ consumers need independent evidence. Missing inventories
and unsupported prior risk acceptances remain open. The RSS-Bridge nginx
checks apply only to its current internal listener and logging settings.

The related util-linux and Kerberos checks verified binary package
ownership and the absence of the affected providers where applicable.
The table counts distinct image, advisory, package and version keys.
Beaver has two scanner occurrences of `CVE-2023-49092` for the same
`rsa` package and version. They share one open review record. Its
earlier rationale described a different application.

### Offline assessment results

The scan completed at 2026-12-22T03:14:51.744Z with the December 21 07:15 UTC advisory snapshot. It covered 118 images, 109 source inputs, the host and the running kernel.

| Queue | Critical | High | Medium | Low | Unknown | Total |
|---|---:|---:|---:|---:|---:|---:|
| Raw before | 41 | 2,285 | 6,522 | 5,776 | 880 | 15,504 |
| Raw after | 41 | 2,277 | 6,522 | 5,776 | 880 | 15,496 |
| Open before | 0 | 292 | 3,900 | 3,468 | 664 | 8,324 |
| Open immediately after deployment | 0 | 494 | 4,102 | 3,625 | 700 | 8,921 |
| Open after review | 0 | 268 | 3,808 | 3,334 | 660 | 8,070 |
| Open with a listed fix | 0 | 66 | 208 | 31 | 144 | 449 |

All 41 critical matches remain in the scan. The ledger records 31 mitigations and 10 component exclusions. The review addressed 851 open items and rechecked six existing nginx mitigations. The ledger received no new risk acceptances. The release check still fails while records await review.

All 181 containers were running at verification. 95 reported healthy and 86 have no configured Docker health check. No failed systemd units were reported. The repository suite passed 1,113 tests. Four focused Python suites passed 24 tests. Compose validation covered 77 files and 213 services with 13 warnings and zero errors.

The private maintenance evidence is under `four-20261222-0238/`. See
`<role>-receipt.json`, `<role>-verified.json`, `<role>-backup.json`,
`sqlite/receipt-debian.json`, `loaded-final.json`, `footprint.json`,
`next/<role>/verified-pair.json`, `next/<role>/native.log`,
`before.json`, `after-raw.json`, `after-scan.json`, `reviews.json`,
`groups.json` and `final-security-queue.json`. The two inventory CSVs
count shared images once by finding and separately for every consuming
container. Avoid summing the container rows.

## Offline follow-up after the 03:14 UTC fleet scan

The review covered 181 running containers without a production restart,
public request, provider search or mail delivery. The earlier releases
above remain in place. These are isolated image results. Raw counts
include repeated package matches. A version-only change counts once on
each side.

| Candidate | Raw before | Raw after | What passed | Remaining release work |
|---|---:|---:|---|---|
| 13ft | 211 | 211 | Six local fetch tests | Authorized cutover and live library check |
| Unfurl | 211 | 211 | Local relative redirect and HEAD handling | Authorized cutover and live library check |
| Priviblur | 454 | 454 | 57 routes registered | Authorized cutover and live library check |
| BreezeWiki | 588 | 588 | Racket PNG parity and local homepage | Authorized cutover and live library check |
| Addy | 60 | 34 | Two SQLite builds, four Rspamd database opens | Mail stack startup, state recovery and release checks |
| DeGoog | 36 | 3 | Isolated desktop, mobile, settings, no-JS and engine tests | State recovery, source verification at rollout and release checks |
| Family Chess | 211 | 211 | ACL copy and archive, two-move game through rollback | ACL caller repairs and fresh package evidence |
| TRIP | 214 | 214 | ACL copy and archive, two synthetic accounts through rollback | Same ACL restrictions |
| LiberaForms | 296 | 296 | ACL copy and archive, 15 PostgreSQL tables through rollback | Same ACL restrictions |

For the first four, the paired checks saw 31 version-only match changes
per image. Both SQLite findings remain visible. Read
[SQLite verification](../../deployment/maintenance/sqlite-final/README.md)
before rechecking the loaded library. The isolated name substitution
only used a disposable process for each candidate. No production reader
has been marked updated by these checks.

For the last three, signed Debian metadata used for replay expired on
December 18. The historical package is for compatibility tests only.
All 44 prior exports remained available. Of seven unchanged consumers
per image, cp, mv, install, sed and tar still import pathname operations.
Imports alone say nothing about reachability. Neither CVE-2026-54369 nor
CVE-2026-54370 was cleared. See the [ACL checks](../../deployment/maintenance/mount-acl-final/README.md).

### Addy replay

Start with the exact BusyBox parent from the approved offline package
inputs. Use a disk-backed task directory as TMPDIR and the one-package
build context in `packages`. It must contain
`sqlite-libs-3.54.1-r1.apk` with SHA-256
`803006cf2eb4bd494858afa517a04aeffa5a15073b77dfae4d7880a27350ecc9`.
Use new local tags for each run. Keep at least 8 GiB available and
serialize all builds with other maintenance work.

```bash
set -eu
recipe=deployment/maintenance/alpine-final
parent=utilibre-busybox:20261220-07016b274f2b
test "$(docker image inspect -f '{{.Id}}' "$parent")" = \
  sha256:1937d659e5207b6074d08b5ac38d95a45874e2e4ab18961b5f221feb1ff241ec
for tag in "$first" "$second"; do
  free -g
  test "$(free -g | awk '/Mem:/{ print $7 }')" -ge 12
  if docker image inspect "$tag" >/dev/null 2>&1; then exit 1; fi
  docker build --network none --pull=false --no-cache \
    -f "$recipe/Dockerfile.sqlite-libs" --build-arg "PARENT=$parent" \
    --build-arg RUNTIME_USER=root -t "$tag" "$packages"
done
python3 -IB "$recipe/verify-pollaris.py" --addy-workdir "$TMPDIR" "$first" "$second"
python3 -IB "$recipe/test_verify_pollaris.py"
```

The no-network test runs only the Rspamd SQLite adapter and static
linkage checks. It opens the same synthetic database on the old build,
new build, old build again and the second new build, checking the engine
version, integrity and one additional row each time. The default Pollaris
verification still checks its own image and user. Rebuilding Pollaris
against the previously retained image passed. The Dockerfile requires an
explicit parent, so BuildKit warns about the missing default.

### Exact decisions

The [offline css-what build](../../deployment/maintenance/css-what-20261211/README.md)
reproduced both module formats from the pinned archives. All supplied
parser and serializer bytes in RSSHub, BiblioReads, Wishlist and DeGoog
matched the 8.1.0 backport. The retained metadata still says 6.2.2.
Each isolated runtime passed seven selector cases. Twelve medium records
were marked mitigated only for the verified image IDs.

[Debian's CVE-2013-4392 note](https://security-tracker.debian.org/tracker/CVE-2013-4392)
requires SELinux. The active security module list excludes it. The
[boot-bound review](../../deployment/maintenance/security-20261122/README.md)
marked 11 host and 49 container records not affected. Neither review
adds a risk acceptance. Both expire on December 29 at 03:14 UTC or
earlier if the applicable evidence changes.

The scan retained all 15,496 raw matches. The queue moved from 8,070 to
7,998 open records, with 0 critical, 268 high, 3,796 medium, 3,274 low
and 660 unknown. The release gate remains closed. The Addy and DeGoog
trials removed a combined 59 raw matches, including 24 high matches,
from the isolated comparisons. Twenty of those highs are open in the
current queue. No candidate reductions were subtracted from the live
counts.

Private evidence under `readers-20261222-0323/` includes the paired
assessments and native logs in `current/`, `addy/`, `degoog/` and
`acl/`, isolated and active mapping checks, the Compose comparisons,
`verified-css.json`, `reviews.json`, `selinux/runtime.json`,
`selinux/review.json` and `final-security-queue.json`. These local files
can contain operational data. Keep them private.

## Four reader upgrades and the 04:08 UTC fleet scan

The first four candidates in the 03:14 assessment went live one at a
time between 04:02 and 04:05 UTC. The [Compose pins](https://github.com/mycelibre/utilibre/commit/b0b10ad4f3d98ea66dfa7a740651ec28810b35d1)
select the tested images with Debian `libsqlite3-0` version
`3.54.1-2+utilibre1`. The upstream app versions stayed the same.

| Service | Local HTTP before and after | Local checks including startup | Open high before | Open high after |
|---|---|---:|---:|---:|
| 13ft | 200 and 200 | 2 | 3 | 1 |
| Unfurl | 200 and 200 | 4 | 3 | 1 |
| Priviblur | 200 and 200 | 3 | 3 | 1 |
| BreezeWiki | 200 and 200 | 3 | 3 | 1 |

The rollout used at most six checks per service. No public or upstream
request was part of verification. No rollback or migration ran. The other
177 containers retained their IDs. All 181 were running, 95 reported
healthy and 86 had no configured Docker health check. No systemd unit
reported failure. The repository suite passed all 1,114 tests. Compose
validation covered 77 files and 213 services with 13 warnings and no errors.

The offline assessment used the December 21 07:15 UTC advisory snapshot
for 118 images, 109 additional inputs and the host. The scanner still
reports both FTS5 advisories on the locally patched package. The review
matched the package, its library hash and the paired assessments to each
deployed image. The single changed library was SQLite. The six other
changed files in each comparison were package records, logs and the
loader cache. A disposable process loaded the expected provider in each
image. Live checks found the installed library with no process mapping
it at inspection. Repeat the [reader check](../../deployment/maintenance/sqlite-final/README.md)
after a restart or image replacement.

The four new image IDs required rechecking 930 previously reviewed
matches, including 244 high. All retained their original deadlines or
earlier. Eight low findings also require the same verified boot.
The two FTS5 fixes for CVE-2026-154739 and CVE-2026-154740 account for
eight new mitigations across four images. The single remaining high
on each is CVE-2026-54369 in `libacl1`. No new risk acceptance was added.

| Queue | Critical | High | Medium | Low | Unknown | Total |
|---|---:|---:|---:|---:|---:|---:|
| Before rollout | 0 | 268 | 3,796 | 3,274 | 660 | 7,998 |
| After rollout and review | 0 | 260 | 3,796 | 3,274 | 660 | 7,990 |
| Open with a scanner-listed fix | 0 | 66 | 196 | 31 | 144 | 437 |

All 15,496 raw matches remain visible, including 41 critical and 2,277
high. The release gate remains closed. The totals exclude projected
savings from any other candidate. Private evidence in
`launch-readers-20261222-0359/` includes the release receipts under
`sqlite/`, paired comparisons under `current/`, the four `*-delta.json`
files, `loaded-final.json`, `bindings.json`, `reviews.json`, `after-raw.json`,
`final-security-queue.json` and `queue-check.log`.

## Later assessments and recovery checks

The 04:34 UTC review of the unchanged 04:08 inventory has 7,987 open
occurrences. These comprise 257 high, 3,796 medium, 3,274 low and 660
unknown. No critical item is awaiting review. Three Grist Deno sandbox
decisions expire on 29 December. The permission rehearsal denied network,
DNS, process and FFI access, and the archive review verified the exact
Deno source archive and members. These are temporary mitigations. The
raw scanner counts above did not fall.

Six Alpine pairs and thirteen Debian pairs were assessed against the
same advisory snapshot within each pair. The Alpine candidates remove
44 of the 64 open highs with listed fixes. The Debian candidates address
another 16. The shadow checks distinguish the fixed advisory from six
continuing version changes per image. Two Penpot images with historical
metadata and the CryptPad installer still need separate work. None of
these 19 replacements has been deployed or counted as a production fix.

DeGoog passed four isolated readiness and schema checks on a synthetic
current database. The legacy fixture did not upgrade offline. Spliit
and Projects passed upgrade, rollback and repeat startup workflows on
disposable PostgreSQL data. The Projects production seed settings could
reset the administrator password at restart. Keep that release blocked
until the seed is handled separately. Protected evidence is stored under
`listed-high-20261222-0425/` with paired scans and workflow receipts.

## Backup retention rehearsal

The 05:06 UTC read-only inventory identified 1,371 eligible generations
(3,688,327,329 logical bytes), 369 kept and seven held. Three historical
Family Chess manifests reference missing SQLite sidecars. Two Donetick
and one SimpleLogin generation lack complete manifests. One expanded
snapshot has an additional file. Unrecognized manual rollback directories
and hypervisor copies were outside the simulation. No production recovery
point was deleted. At 05:30 UTC, one pack and one Beaver Habit Tracker
copy had reached the cutoff, bringing the preview to 1,373 generations
(3,694,136,631 logical bytes). The same seven holds remained. The supervised
cleanup now checks the digest of the complete reviewed plan before any
deletion. See the [activation and verification procedure](../../deployment/storagebox/RETENTION.md).

## First supervised rotation and rollout

At 12:06 UTC, the operator checked the latest off-site and recovery receipts
and reconciled the reviewed list with eight more generations that had aged
past their limits. The locked cleanup removed 1,381 expired local generations
(3,699,807,762 logical bytes). The next inventory found 369 retained and
none eligible for removal. Physical savings depend on hard links and the
storage underneath the VM. The remote preview retained nine snapshots and
selected zero for removal. The next upload must confirm the remote age
limit in its receipt. Both daily timers are enabled. Hypervisor backups
remain outside this check.

Seven October generations totalling 2,032,261 bytes remain on hold.
The three Family Chess databases match the available checksums, but
their manifests also list missing SQLite sidecars. The two Donetick base
databases pass SQLite integrity checks, but the backups have no manifest.
SimpleLogin also lacks a manifest. The expanded snapshot has a configuration
file outside its manifest. The available database checks do not establish
a full recovery point. The operator should review these seven exceptions
again by 23 December, confirm replacement coverage and document the
disposition of the extra configuration file before any further removal.
Until cleared, the local rotation reports a failure when it encounters
these holds. The other eligible generations can still rotate.

## Five service releases

The portal uses the assets built from `5decf28`. Two builds produced
identical digests for all 244 files. The isolated production image passed
20 task routes across English and Spanish, launch links, sitemaps and
locale checks, including the two Spanish redirects. The running image
matched the file digests. Both merge pages, the sitemap and the health
endpoint returned HTTP 200 on loopback. These checks cover the origin.
They do not establish public edge availability or search indexing.

| Service | Raw matches before | After | Checks |
|---|---:|---:|---|
| Priviblur | 458 | 454 | Settings, robots, cache round trip across upgrade and rollback |
| Beaver Habit Tracker | 217 | 214 | Isolated account, browser, recovery and rollback checks, live backup |
| Spliit | 24 | 6 | Isolated PostgreSQL workflow and rollback, backup restore, unchanged live schema |
| DeGoog | 37 | 4 | Four isolated starts on the current schema, unchanged live settings |
| Portal | 0 | 0 | Repeated builds, unit and mobile/desktop browser tests |

The rows use the production queue counts. A stand-alone image scan can
count the same advisory and package more than once. Both Python services
removed the affected orjson runtime. Priviblur uses Python's JSON library
for the server and cache. Beaver uses NiceGUI's built-in JSON fallback.
NiceGUI still declares orjson as a dependency. Keep the upstream lock
intact, verify the fallback on each rebuild and revisit the exception when
a fixed dependency is available. The public source archives include the
runtime recipes. No database or gateway container was replaced.

The 12:29 UTC scan covered 118 images, 109 source targets and the host
using the same advisory data as the 10:36 scan. All 181 containers ran
and all 95 configured health checks passed. The review revalidated 432
earlier component decisions against the new image identities. It checked
the filesystem differences, deployed package contents, prior evidence,
SQLite providers and platform conditions. Expiry dates did not change.
The Windows-only cross-spawn advisory remains visible in Spliit's raw
results. The running Node process and image are Linux, outside the
[platform scope of that advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).

| Measure | Before | After review |
|---|---:|---:|
| Raw matches | 15,564 | 15,506 |
| Awaiting review | 8,059 | 8,007 |
| Critical awaiting review | 2 | 0 |
| High awaiting review | 372 | 352 |
| Medium awaiting review | 3,747 | 3,724 |
| Low awaiting review | 3,290 | 3,283 |
| Unknown awaiting review | 648 | 648 |

The fleet check remains open. Of the 41 raw critical matches, 31 have
time-limited mitigations and 10 were determined inapplicable to the
current deployment. Of the open highs, 73 have scanner-listed fixes.
The private evidence directory `rollout-20261222-1204` contains the
rotation receipts, paired scans, release receipts, runtime evidence,
review decisions and final queue.

All 1,121 repository tests passed with the pinned header fixtures.
Portal checks included 186 unit tests and 122 browser tests on Chromium
desktop and mobile profiles. These profiles do not establish results on
a physical low-memory phone. Compose validation reported 13 warnings
and no errors.

There were 22 paired image assessments in this run. Only the five services
in the table changed. The 13 Debian comparisons each confirmed two fewer
advisory matches and six continuing records whose installed version
changed. They still need service-specific release checks. Projects, ntfy,
Addy and the shared Valkey deployment also remain on their prior images.
The totals above exclude all potential improvements from staged images.

### Independent blockers

The Projects update remains on hold pending operator review of initial
account setup. Verify the effect on existing sign-in and administrative
permissions before changing the service. Test the backup and startup
procedures together.

The PrivateBin updater stopped at the application advisory check at 09:05
UTC. The [upstream advisory](https://github.com/PrivateBin/PrivateBin/security/advisories/GHSA-3q33-rc6j-j74q)
covers 2.1.1 and lists no patched release at review time. Two simultaneous
reads of a burn-after-reading paste can both succeed. Use a password and
communicate it separately from the link. Treat the option as insufficient
to guarantee a single reader. Check the next upstream fix before changing
the approved advisory fingerprint. The updater failure is separate from
the package scan.
