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
