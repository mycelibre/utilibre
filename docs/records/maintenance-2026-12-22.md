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

The first pass held seven October generations totaling 2,032,261 bytes.
Three Family Chess manifests listed missing SQLite sidecars. Two Donetick
databases passed integrity checks but had no manifests. SimpleLogin also
lacked a manifest. The expanded snapshot included an extra configuration
file. Rotation refused to remove any of these generations automatically.
The [follow-up](#backup-exceptions) records their resolution.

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
changed. At that point 17 updates were staged. The totals above
exclude the effect of those replacements.

## Follow-up releases on 22 December

The follow-up deployed 14 of those 17 remaining image updates, plus a
separate PrivateBin application fix. The 15 updates replaced 18 containers
because two proxy images serve five containers. The fleet inventory matched
the expected changes. All 181 containers were running and all 95 configured
health checks passed. These checks cover internal service health. No public
traffic or user sessions were used for the tests.

### Application fixes

The [PrivateBin advisory](https://github.com/PrivateBin/PrivateBin/security/advisories/GHSA-3q33-rc6j-j74q)
stopped the updater at 09:05 UTC. The scanner reported zero package findings
on both PrivateBin images. It did not detect the application race in concurrent
burn-after-reading requests. The new image carries the six implementation
files from [the upstream fix](https://github.com/PrivateBin/PrivateBin/pull/2187)
on 2.1.1. We checked the source and replacement hashes, PHP syntax, isolated
paste and rollback behavior, the running files and the updater. The
[updater instructions](../../deployment/utilibre/privatebin-updater/README.md)
explain how to review a successor. Readers can still copy what they read.

Projects now disables the administrative seed on routine SSO startup.
The [installation instructions](../../deployment/projects/README.md)
cover initialization on an empty installation. We tested both startup
paths in isolation and checked a database backup before deployment.
The account identities, SSO associations, password hashes, administrative
permissions and schema matched across the replacement.

### Other release checks

- Addy passed the isolated mail fixtures. We checked the backup, migration
  state, empty delivery queue, active mail services and firewall.
- We checked Gathio with a disposable event and calendar export, then
  checked the database dump, cluster identity, schema and extensions.
  Penpot checks included an isolated database and profile request.
- The other Debian updates covered RSS-Bridge, Uptime Kuma, KitchenOwl,
  linkding, Grist, FreshRSS, RSSHub, the identity worker and the proxies
  for 13ft, Unfurl, Records, TRIP and Wallabag. Unfurl rolled back during
  a readiness check and passed on retry after waiting for its companion.
- ntfy remains on its original container by operator request. Its
  replacement passed an isolated publish and receive test. Plan for a
  disconnect and loss of up to one hour of cached messages at restart.
  The identity server had an open connection throughout the quiet check.
  All four Valkey stores were populated. These three updates remain staged.

### Backup exceptions

The seven approved October holds were removed after replacement checks.
The [retention record](../../deployment/storagebox/RETENTION.md) covers
the separately preserved configuration and the clean inventory.
The replacement checks covered two December recovery points per set,
including manifests, recovery receipts and relevant database or archive
checks. Family Chess covers configuration only. Expired guest games
cannot be restored from these copies.

### Scan and remaining work

The 13:27 UTC scan used the same vulnerability database and scanner as
the preceding pass. It covered the host, 118 running image IDs and the
tracked inputs. Counts refer to package and target pairs. Several pairs
can refer to one advisory.

| Measure | Before | After |
| --- | ---: | ---: |
| Raw matches | 15,506 | 15,441 |
| Raw critical | 41 | 41 |
| Raw high | 2,429 | 2,389 |
| Awaiting review | 8,007 | 8,378 |
| Open critical | 0 | 0 |
| Open high | 352 | 335 |
| Open high with a listed fix | 73 | 43 |
| Open medium | 3,724 | 3,899 |
| Open low | 3,283 | 3,455 |
| Open unknown | 648 | 689 |

The 41 raw critical findings include 31 mitigations and 10 component
exclusions. We rechecked source and runtime bindings, including the
Grist Deno sandbox and the identity worker's libxml2 backport. The
reviews retained the original deadlines for unchanged evidence. The
new images reopened previously accepted risks and findings with
insufficient evidence. The security queue check still fails. Temporary
runtime decisions include an inactive sudo logging daemon and a SQL
Server driver on the internal monitor with no SQL Server targets.
Recheck those decisions before configuration changes or by 24 December
at 00:37 UTC, whichever comes first.

Of the 43 open high records with listed fixes, 35 cover running images
and eight cover build inputs.

- The three staged updates account for 13. Keep ntfy online until its
  maintenance window. Its tested local image ID is
  `sha256:8037eae6ec746d8eb9fcd4e95d5277e023a7b3c0028ca860df3d9159b180fa3e`.
  Recheck both images, rescan, confirm the maintenance window and warn
  subscribers of cache loss. Verify publish and receive in isolation.
  Check service health and subscriber reconnection after the change.
  Reverting the image cannot recover memory-only messages.
- The other 30 include 15 parse5 and seven mysql2 matches across runtime
  and build inputs, four account-package matches on CryptPad and Penpot,
  two PostgreSQL image Kerberos records, and one each for Wishlist's
  HTTP cache package and Beaver's docutils. Check compatibility in each
  consumer before replacing libraries or changing source locks.

The 1,121 repository tests and 21 PrivateBin updater tests passed.
Compose validation reported 13 warnings and zero errors. Syntax and
duplicate checks passed. All 15 rollback images remained available.
The operator evidence directory `remaining-20261222-1244` contains
the release checks, scan snapshots, exact reviews, recovery receipts
and retention recheck. Keep these records private.

## Docutils and Node.js library updates

The 15:31 UTC inventory covers all 118 running images. Eleven applications
changed in two groups. Each replacement passed a comparison against its
original image using the same advisory snapshot, a file comparison and
application checks. The production checks used the internal network.
External routing and public browser access were outside this run.

| Measure | 13:27 UTC | 15:31 UTC |
| --- | ---: | ---: |
| Raw matches | 15,441 | 15,416 |
| Raw critical | 41 | 41 |
| Raw high | 2,389 | 2,365 |
| Awaiting review | 8,378 | 8,356 |
| Open critical | 0 | 0 |
| Open high | 335 | 311 |
| Open high with a listed fix | 43 | 19 |
| Open medium | 3,899 | 3,901 |
| Open low | 3,455 | 3,455 |
| Open unknown | 689 | 689 |

The 24 removed high findings cover 16 running-image records and eight
build inputs. All 41 raw critical matches remain visible. Reviewers
recorded 31 mitigations and 10 findings that do not affect these builds.
Rechecking evidence for a new image does not fix a package or extend a
temporary decision. The medium count rose by two after one fix and three
reopened CVE-2026-148716 reviews on Wishlist, Rallly and Reactive Resume.
The security queue check fails with 8,356 outstanding records.

### Live changes and verification

- Beaver Habit Tracker now uses Docutils 0.23.1. The isolated exercise
  covered two accounts, export and import, SQLite integrity and recovery
  on the previous application image.
- Wishlist, Spliit, Rallly and internal Uptime Kuma now use mysql2 3.25.0.
  Each replaced copy passed queries on disposable MariaDB data, including
  named parameters, Unicode, JSON and rollback. Wishlist and the internal
  monitor also received parse5 8.1.1. Wishlist's http-cache-semantics
  4.3.0 passed 13 cache checks. We make no claim that this resolves the
  separate disputed CVE-2026-93748 finding.
- Tests used fictional Wishlist users and uploads, Spliit expenses across
  upgrade and rollback, Rallly invitations and an isolated monitor startup
  with database checks. The outside monitoring VM did not change.
- BiblioReads, DeGoog, Gathio, Grist, RSSHub and Reactive Resume received
  parse5 8.1.1 with entities 9.0.0. We checked application startup and
  parser imports in isolation, both Grist jsdom consumers, the current
  DeGoog schema, Gathio event workflows, and Resume login, import, editing,
  PDF output and recovery. The file comparisons for Grist and RSSHub
  covered 52,540 installed files and found no differences from the
  assessed images.

We verified the npm signature and integrity data for the replacement
packages and checked the Docutils wheel digest. The repository includes
updated npm, pnpm and Yarn inputs. Grist's targeted parse5 resolution
crosses a major version and Yarn warns about it. The tests exercised the
actual consumers. The frozen lock checks did not rebuild the full Grist,
Rallly or Reactive Resume applications from source. Markmap passed a
clean build and 13 isolated browser checks. Its build input changed
without replacing the running bundle.

After both groups, all 181 containers ran and all 95 configured health
checks passed. Only the eleven intended containers changed identity.
None of their replacements restarted. All eleven previous images remain
available for recovery. The repository suite passed 1,121 tests. Compose
validation reported 13 warnings and zero errors. Syntax and duplicate
checks passed. The retention dry run covered 27 classes, with 377 recovery
points kept, none held and none eligible for deletion.

### Remaining high findings with a listed fix

| Service | Records | Next action |
| --- | ---: | --- |
| ntfy | 6 | Keep the staged update for a notified window. A restart loses cached messages. |
| Valkey | 6 | Verify recovery and coordinate dependent services before rotating the four populated stores. |
| Identity server | 1 | Recheck the staged update when existing connections have drained. |
| CryptPad | 2 | Test the account package update with the installer and arrange a quiet window. |
| Penpot | 2 | Reconcile the historical package metadata with the actual frontend and exporter files. |
| PostgreSQL | 2 | Test krb5-libs 1.22.4-r0 on both images and plan recovery for the eleven database containers. |

The next review deadline is 24 December UTC. Recheck the internal
monitor's temporary decisions before 00:37 UTC or any configuration
change, whichever comes first.

### Source offers

The [rebuild instructions](../../deployment/maintenance/node-security-20261222/README.md)
describe the parent image requirements. We checked these SHA-256 digests
against the installed archives and verified the source index entries.

| Archive | SHA-256 |
| --- | --- |
| `beaverhabits-utilibre.tar.gz` | `2e85a4316c3be3d5e725552f56fc683d73f1399d193a4416d20299a6046dba49` |
| `node-libraries-20261222-source.tar.gz` | `3dee52d755dfa7198d1e1b67b73e1129f35b0712a7cf9bca8eb3ce515e730301` |
| `node-parse5-20261222-source.tar.gz` | `ec72a69b57282bdb108bb7d3a75d30a3af9701ac47cda892a01bdda681fb9632` |

Keep the operator receipts, scans, trial records and deployment checks
in the private evidence directory `repair-high-20261222-1441`.

## Host update and staged service repairs

The host moved from [Debian sudo](https://security-tracker.debian.org/tracker/source-package/sudo)
`1.9.16p2-3+deb13u5` to `1.9.16p2-3+deb13u8`. We verified both packages
against authenticated indexes and kept the previous package for recovery.
The package audit, payload comparison and sudoers parser checks passed.
The installation preserved the configuration and authentication state.
No running service needed a restart.

### Isolated comparisons

Both sides of each pair used the same advisory snapshot. The table counts
all scanner matches per image. Production still uses the original images.

| Image | Original | Candidate | Open high records with fixes covered |
| --- | ---: | ---: | ---: |
| PostgreSQL 16.15 | 8 | 0 | 1 |
| PostgreSQL 17.11 | 8 | 0 | 1 |
| CryptPad | 205 | 203 | 2 |
| Penpot frontend | 504 | 502 | 1 |
| Penpot exporter | 912 | 910 | 1 |

- For the two PostgreSQL images, the first Kerberos update left a
  scanner match. The [Alpine 3.24 package](https://pkgs.alpinelinux.org/package/v3.24/main/x86_64/krb5-libs)
  `1.22.5-r0` cleared it. The offline recipe in
  `deployment/maintenance/alpine-final/Dockerfile.pg-krb5` checks the
  archive hash, signature, starting version and remaining package inventory.
  `check-pg-krb5.py` tested upgrade, rollback, a second upgrade and a fresh
  logical restore. Both database versions retained their respective dump
  hashes. Coordinate the eleven live databases with their applications
  before rotation. Recheck backups and connections at cutover.
- The account package updates address CVE-2026-150246. We compared 39
  installed files for CryptPad and 31 for each Penpot image against
  authenticated archives. Each comparison kept six continuing matches
  whose package versions changed. CryptPad passed isolated editor,
  configuration and rollback checks. The Penpot export and editing trial
  included the staged `shadow-20261216/penpot-render.patch`. Verify that
  startup change together with the images before production rollout.
- The existing Valkey candidate passed three synthetic snapshot transfers
  for each configuration across four launches. These covered upgrade,
  rollback and a second upgrade. Run `alpine-final/check-valkey-recovery.py` with the two
  immutable image IDs, disk scratch path, `--user` and `--maxmemory`.
  The test explicitly saves fictional records. The four live stores have
  persistence disabled. Keep their writers and data intact until a
  coordinated cutover. Keep ntfy online until its notified window and
  recheck identity server connections before replacement.
- Registry signatures and SHA-512 digests checked out for semver 6.3.2
  and 7.8.6. Isolated processes loaded replacements at 29 locations in
  14 images. The separate CryptPad mount trial used a candidate lock,
  both semver consumers and a fictional token. These are compatibility
  checks. Image builds, source offers and release checks remain pending.

### Assessment and review controls

Saved images over 1 GiB require an explicit `--large-image-sha256` pin,
at least 8 GiB of disk headroom after staging and a maximum export size
of 1,536 MiB. The isolated scanner can unpack Chromium with a 320 MiB
per-file limit for that case. Ordinary scans retain their original bounds.

For [CVE-2026-146838](https://security-tracker.debian.org/tracker/CVE-2026-146838),
the locale check identified 47 Debian high and six [Ubuntu medium](https://ubuntu.com/security/CVE-2026-146838)
records on 29 images. The 35 read-only containers lacked the affected
locale data at inspection. An operator can record a temporary mitigation
for up to seven days. The queue checks the exact image, package, running
roles, start time, mounts and locale evidence again. Missing evidence,
changed bindings or a listed fix invalidate the mitigation. The probe
cannot approve findings or change the raw scan.

The repository suite passed all 1,124 tests with the pinned advisory
evidence. Compose validation returned 13 warnings and zero errors.
Reconstruction and reversal checks passed for all 115 source entries after
the Priviblur replay record was refreshed. Keep the authenticated packages,
reports and staging receipts private under `queue-20261222-1550`.

### Production queue at 16:26 UTC

The offline scan finished on all 118 images. We verified the same 181
running containers and 95 passing health checks. Only the host sudo
records changed. Two low findings remain on its new version with no
listed fix. The five removed records included a previously mitigated
high, one open medium and three open records of unknown severity.

| Measure | 15:31 UTC | 16:26 UTC |
| --- | ---: | ---: |
| Raw matches | 15,416 | 15,411 |
| Raw critical | 41 | 41 |
| Raw high | 2,365 | 2,364 |
| Awaiting review | 8,356 | 8,352 |
| Open critical | 0 | 0 |
| Open high | 311 | 311 |
| Open medium | 3,901 | 3,900 |
| Open low | 3,455 | 3,455 |
| Open unknown | 689 | 686 |
| Open with a listed fix | 381 | 377 |

The queue check remains red. Of 41 raw critical findings, 31 have
mitigations and ten have a scoped not-affected decision. All 19 open
high records with listed fixes have staged images across eight image
pairs. No new decisions were recorded. The next eight reviews expire
on 24 December, starting with internal Uptime Kuma at 00:37 UTC and
RSS-Bridge at 03:17 UTC.

### RSS-Bridge follow-up

After the production scan we staged [Debian nginx and nginx-common](https://security-tracker.debian.org/tracker/source-package/nginx)
`1.22.1-9+deb12u12` on the existing RSS-Bridge image. The recipe is
`shadow-20261216/Dockerfile.rssbridge-nginx`. The comparison found six
changed files and 7,418 unchanged. The nginx binary matched the archive.
Scanner matches fell from 550 to 526. The 24 removed records were already
mitigated in production (eight critical, ten high, six medium). Sixteen
others changed version only. The original, candidate and rollback all
passed nginx and PHP-FPM configuration checks and isolated HTTP tests
for the homepage, security contact redirect, unknown paths and method
restrictions. We did not fetch remote feeds. The live listener had an
established connection. Wait for a quiet interval and review the
remaining decisions against the replacement image before deployment.

## 17:34 UTC production review

The scanner counts a match for each affected package and target. One advisory
can appear several times. A match can remain after a verified backport or
after inspection shows that a binary package lacks the affected component.
The review queue counts only records still awaiting a current decision.
Image changes invalidate decisions tied to the previous image.

| Measure | Before | After deployment |
| --- | ---: | ---: |
| All scanner matches | 15,411 | 15,345 |
| Critical scanner matches | 41 | 33 |
| Critical awaiting review | 0 | 6 |
| High scanner matches | 2,364 | 2,333 |
| High awaiting review | 311 | 597 |
| All awaiting review | 8,352 | 9,526 |

Before deployment the 41 critical matches had 31 mitigations and ten
not-affected decisions. After deployment 19 have mitigations, eight have
not-affected decisions and six await review on new images. All six have
technical evidence for review. We did not carry over risk exceptions.
The queue validation check remains open. These numbers include no proposed
decisions.

### Deployed changes

- Thirteen of the original 19 high records with available fixes disappeared
  from the active scan. We rotated eleven PostgreSQL containers with the
  Kerberos update, four Valkey caches with the BusyBox update, and the
  account packages for CryptPad, both Penpot roles and the Authentik server.
  The six remaining records belong to ntfy. Keep its tested replacement
  staged for a maintenance window because restarting disconnects subscribers
  and loses the in-memory message cache.
- RSS-Bridge moved to nginx and nginx-common 1.22.1-9+deb12u12. Four
  advisories across the two packages account for the eight removed
  critical matches. The same update removed ten high and six medium
  matches. Sixteen records changed version only. The isolated route checks
  passed on the old, new and rollback images. We checked the live homepage
  over loopback without requesting remote feeds.
- The Penpot renderer now supplies its required local configuration on
  2.19.5 without copying login settings or the public origin. We checked
  15 package payloads against pinned archives in both the image and the
  running frontend. All 1,063 files and 21 links matched. The loaded nginx
  libraries matched too. Twenty reopened high records with listed fixes
  point to older status.d version labels. The active versions meet those
  fixes. We retained the labels and raw results.
- We verified the 53 temporary CVE-2026-146838 mitigations across 35
  containers, including the affected roles after restarts. They cover
  47 high and six medium matches and expire on December 29 at 16:06 UTC.
  They depend on the measured locale configuration. Recheck drift or
  expiry and continue tracking upstream fixes.

### Recovery and verification

Before the database rotations we restored 24 database dumps in isolated
containers. The exercise excluded owners and grants. Live cluster identifiers
and database lists matched afterward. SimpleLogin's jobs worker required
a forced stop after its graceful timeout and reconnected after restart.
Rallly's working app credential matched Compose. The database container
retained its older initialization setting. No credentials were changed.

We verified transfer of 3,185 cache entries with expiry information.
Kittygram's first cutover rolled back after a connection refusal, retaining
all nine entries. The retry waited for readiness and passed. Transient
RSSHub and Priviblur health warnings cleared.

The final pass checked 117 active images, host packages and tools, and
source inventories with the same advisory snapshot. All 181 containers
were running, all 95 configured health checks passed, and 121,572
comparisons across the 20 replaced containers found no file mismatches.
Five internal application checks passed. We made no public edge requests.

## 21:16 UTC production review

After the 17:34 scan, the three approved review batches accounted for
1,031 decisions. The starting queue below includes those decisions.
The evening update replaced six containers using three images. We used
the same advisory snapshot for both production scans.

| Measure | Before evening deployment | After deployment |
| --- | ---: | ---: |
| All scanner matches | 15,345 | 15,150 |
| Critical scanner matches | 33 | 33 |
| Critical awaiting review | 0 | 0 |
| High scanner matches | 2,333 | 2,333 |
| High awaiting review | 261 | 261 |
| All awaiting review | 8,495 | 8,355 |
| Awaiting review with a listed fix | 345 | 187 |

The 33 critical matches have 23 mitigations and ten not-affected decisions.
The new images removed 161 open records. SimpleLogin had 21 existing
matches that require fresh review on the replacement image, 20 medium
and one low. Three of these have a listed fix. We carried no decisions
across the image change.

### Released images

| Deployment | Matches on parent | Matches on replacement | Open records removed |
| --- | ---: | ---: | ---: |
| Pollaris web and worker | 61 | 0 | 61 |
| Addy database | 119 | 59 | 46 |
| SimpleLogin web, SMTP and jobs | 178 | 104 | 54 |

- Pollaris updated 16 Symfony packages and Twig. Isolated tests exercised
  voting, export, deletion and recovery with the previous image. The
  change took about 19 seconds. The old worker required a forced stop
  after 15 seconds with the queue empty. Database fingerprints matched
  before and after the change. The
  [source supplement](https://pollaris.utilibre.org/utilibre-source/pollaris-dependencies-20261222-source.tar.gz)
  has SHA-256 `b542709548da32fa403da7d791a2ef28584e5a178926f1f4288c7c299ef8f912`.
  We verified the archive at the local origin.
- Addy updated 12 Ubuntu packages in its database image. MariaDB stayed
  at 12.2.2. We exercised isolated backup recovery and TLS 1.2 and 1.3.
  The live mounts and schema matched after the change.
- SimpleLogin updated 24 Ubuntu packages. We checked for idle connections
  and jobs before the change, tested recovery in isolation and checked the
  firewall, local web response and SMTP greeting and NOOP after startup.
  These checks did not send mail or establish end-to-end mail delivery.

We verified 1,313 file digests across the six containers. The other 175
container IDs were unchanged. All 181 containers were running and all 95
configured health checks passed. We made no public edge requests.

### Staging and outstanding work

The [build inventory and instructions](../../deployment/maintenance/runtime-20261222/README.md)
cover 21 paired image comparisons. No candidate added an advisory and
package combination in those comparisons. Of the 330 original open records
with listed fixes outside ntfy, 161 cleared in production, 144 cleared
only in staging and 25 still need separate fixes.

The 18 staged images cover Wallabag (54), Addy application (34), Mumble
(23), Redlib (11) and 14 Node.js images (22). Active connections held
the Mumble and Redlib changes. Redlib's isolated startup also depends on
external authentication. The other changes need service-specific release
and recovery checks, source publication where applicable and review of
decisions tied to the old images. The 15 ntfy records, including six high,
remain scheduled for the December 23 maintenance window. Both timers and
the deployment input checksums passed verification.

The other 255 open high records had no scanner-listed fix. We checked
177 runtime matches, 71 host package and kernel matches and seven tracked
Go module inputs. Observing a library in process memory or missing it in
a single sample cannot settle whether an application is affected.

Of 4,579 existing decisions due through December 28, the earlier evidence
digests matched for 4,396. Four had targeted runtime, kernel or header
checks and 179 need manual evidence review. Digest checks establish file
integrity only. No review deadlines were extended.

### Two later staging checks

A fresh comparison of SimpleLogin with Ubuntu's updated patch package
went from 104 matches to 103. The medium record cleared in staging.
A low finding for the same package remains on the new version. Wakapi's
updated Debian trust bundle went from 150 to 148 roots. Its image went
from four matches to three. Neither build introduced a new advisory and
package combination. The [replay instructions](../../deployment/maintenance/runtime-20261222/README.md)
include both updated inputs.

Neither update was applied to production. Of the 187 open records with
listed fixes, 146 now have tested changes in staging, 15 are assigned to
the ntfy window and 26 need other repairs. The last group includes two
SimpleLogin browser dependencies that require further compatibility review.

## 22:30 UTC production review

The operator approved brief interruptions to Redlib and Mumble. We replaced
one container at a time using locally tested images. No other service was
restarted. Timings below run from the start of container replacement to
the first successful local check. They exclude client reconnection time.

| Service | Local check | Time | Raw matches before → after | Open records with listed fixes removed |
| --- | --- | ---: | ---: | ---: |
| Redlib | HTTP 200 on `/settings` | 2.16 s | 51 → 40 | 11 |
| Mumble | TLS login and authenticated UDP response | 2.25 s | 217 → 176 | 23 |

Redlib had two open TCP connections at replacement. Connection counts
cannot identify individual users. The application executable still matches
the reviewed 0.36.0 build. The local settings check does not exercise Reddit.

Mumble reported zero other authenticated sessions immediately before the
change. A fresh SQLite backup passed integrity checks. An isolated copy
started successfully on the original, replacement, rollback and replacement
images in sequence. The schema stayed unchanged. The live test sent a
silence packet to its own session only. It sent no audio to a channel.

The same advisory snapshot covered 117 live images. Both services matched
their paired image assessments by package, version, advisory, severity
and count. We compared 66 updated files against the expected digests.
All 181 containers were running and all 95 configured health checks passed.

| Measure | Before | After |
| --- | ---: | ---: |
| Raw scanner matches | 15,150 | 15,098 |
| Critical awaiting review | 0 | 0 |
| High awaiting review | 261 | 261 |
| Awaiting review with a listed fix | 187 | 153 |
| All awaiting review | 8,355 | 8,333 |

Twelve earlier decisions need fresh review on the replacement images.
This offsets part of the 34 open records removed. The 33 raw critical
matches remain visible with 23 mitigations and ten not-affected decisions.

Of the remaining 153 records with listed fixes, 112 have staged updates,
15 belong to the separate ntfy window and 26 need other repairs. The ntfy
container, pinned files and two timers were unchanged. We made no public
edge requests.

### SQLite staging and technical review

We staged [18 SQLite updates](../../deployment/maintenance/sqlite-final/README.md#december-22-extended-staging)
for 22 running roles. The two FTS5 advisories account for 38 open high
records in these images, including two for the internal Kuma shell.
The host's two records are outside this batch. Grist and Kuma depend on
their earlier staged semver updates.

We checked the parent layers, every added layer and the installed binary
digests. The three library builds each passed four isolated runs on a
fictional database, switching back to the original build and then to
the replacement. Each run checked backups and integrity. The separate
shell checks exercised FTS5 and database integrity. Radicale and TURN
each changed three files, the library and two package records.

All 18 paired comparisons passed against one advisory snapshot. The
601 changed scanner rows differed only in package version. Both FTS5
advisories remained visible for each targeted package. The separate
3.46.1 package records on Penpot's frontend stayed unchanged.

The current images carry 3,799 previous decisions, including 18 critical
decisions. Check the evidence for the replacement images and test each
application and its recovery path before deployment. No SQLite candidate
in this batch went live.

Separately, 16 proposed reviews passed validation. They cover the 12
records reopened on Redlib and Mumble, two SimpleLogin records and two
Authentik records. Eight concern Mumble's disabled Bonjour integration
and absent Avahi daemon. Eight depend on the exact locale data and
runtime configuration. All 16 remain open pending operator review.
We extended no deadlines.

## 23:18 UTC production review

We replaced only the Addy and Wallabag application containers. We verified
the two source archives against the build inputs, rehearsed database
recovery in isolation and checked all 275 changed regular files after launch.
The local Wallabag check passed after 8.4 seconds. Addy responded over
HTTP after 41.7 seconds and passed its SMTP check after 43.8 seconds.
The SMTP check sent no mail. These times measure local readiness. We made
no public edge requests.

The follow-up scan covered all 117 images. Addy's application image fell
from 34 scanner matches to zero and Wallabag's from 59 to five.

| Fleet measure | Before | After |
| --- | ---: | ---: |
| Raw scanner matches | 15,098 | 15,010 |
| Awaiting review | 8,333 | 8,249 |
| Awaiting review with a listed fix | 153 | 67 |
| High awaiting review | 261 | 265 |
| Critical awaiting review | 0 | 0 |

Four earlier high decisions reopened after the Wallabag image and proxy
runtime changed. We rechecked the backport, installed package contents
and locale conditions and added these records to the 16 earlier drafts.
All 20 remain open. The 33 critical matches still have 23 mitigated and
ten not-affected decisions.

We also [staged CryptPad's semver update](../../deployment/maintenance/runtime-20261222/README.md#cryptpad-offline-staging).
The isolated comparison of the two locks removed one medium match.
We exercised start, upgrade, rollback and reapplication on a disconnected
copy. The five paths checked on each run covered page loading and
configuration. Collaborative editing remains untested. The live service
had established connections and stayed on the previous package.
The ntfy timers and their pinned inputs were unchanged.

All 181 containers were running. All 95 containers with health checks
reported healthy. The other 86 have no container health check.
