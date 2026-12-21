<!-- SPDX-FileCopyrightText: 2026 Mycelibre contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# Runtime repairs and recurring reviews, 21 December 2026

## Release record

On the maintenance branch, `e35aa66` pins 20 static service images and
`7b92370` pins OpenGist, PrivateBin and Candlr. OpenGist and PrivateBin
kept their application bytes. PrivateBin remains at 2.1.1 and its updater
policy follows the replacement image. Candlr uses the
[staged Vite repair](../../deployment/candlr/stage-vite.mjs) and retains
other package findings. Deployment receipts, image identities, paired scans,
native checks and public response codes are private under
`/var/lib/utilibre-maintenance/six-20261221-0200/`. Separate approval is
required for any future deployment and for public checks.

A runtime pin describes the exact release input. Preserve the previous
image and Compose file for each service. Recheck all consumers, startup,
backups, data compatibility and the approved source offer before an upgrade.
Do not infer a data rollback from an image rollback. Keep application-specific
tests and the normal release process even for a package-only layer.

## Daily planning and offline replay

1. The existing security-review timer builds the queue. Inspect
   `security-queue.json` under the maintenance directory. `busybox.units`
   contains sorted exact parent IDs, consumer names, package versions and
   finding keys. `busybox.blocked` contains manual cases. A partial scan
   yields an incomplete plan. The original findings and deadlines remain
   authoritative. This planner currently covers the three Alpine sibling
   packages only.
2. Follow the [existing offline trial procedure](maintenance-2026-12-17.md)
   with [busybox-plan.sh](../../deployment/maintenance/alpine-final/busybox-plan.sh).
   Pass the explicit third argument `20261220` for the December 20 profile.
   Check the vendor signatures and digests before using
   [Dockerfile.busybox](../../deployment/maintenance/alpine-final/Dockerfile.busybox).
   The reviewed branches are 3.22, 3.23 and 3.24, with BusyBox 1.37.0
   revisions 24, 34 and 35 respectively. Adding another revision requires
   another package review and matching planner tests. Never use a floating tag.
3. Use the private inventory from the reviewed build. The December 21 input is
   `rollout-20261221-0059/prepared-inventory.json`. Its `images` array binds
   each `image` and `newId` to an exact `newTag`, `names`, `branch`, `prior`,
   `version`, `configuredUser`, `configUnchanged`, package count `packages`
   and the original `files["lib/apk/db/installed"]` SHA-256. Use only a
   trusted build inventory. Keep it separate from user content.
4. Run the following in the repository as the authorized local operator.
   Set `TMPDIR` to an existing private task directory under `/var/tmp/codex/`.
   Keep the output private. The replay runs only the local images' cat
   command with no network or production mounts. It checks all consumers,
   parent layers, configuration and the entire package version inventory.
   Exit 2 means some units are blocked. Exit 1 means the run is unusable.

```sh
umask 077
state=/var/lib/utilibre-maintenance
tools=deployment/maintenance/alpine-final
inventory="$state/six-20261221-0200/current-inventory.json"
node "$tools/busybox-replay.mjs" "$inventory" > "$TMPDIR/replay.json"
```

   The first replay detected a consumer change on the shared gateway.
   Kittygram already ran the exact replacement. The revised private inventory
   above records the original inventory hash and binds the remaining 42
   consumers after checking all 43 against the scan and Docker. Do not edit
   out a consumer merely to clear a mismatch. Reconcile any further change
   with the release record and verify both image IDs first.

5. Choose a verified full `sha256:` parent ID. For an optional separate
   assessment, set `PARENT`, `SNAPSHOT`, `SANDBOX` and `OUTPUT`. Use a
   [reviewed captured snapshot](../../scripts/assess-repair-candidate.py),
   the pinned bubblewrap binary and a new direct child directory under
   `/var/lib/utilibre-maintenance/`. Only one pair is exported at a time.
   Keep the VM's disk and RAM reserves. No databases are downloaded.

```sh
node "$tools/busybox-assess.mjs" --inventory "$inventory" \
  --parent "$PARENT" --snapshot "$SNAPSHOT" --sandbox "$SANDBOX" \
  --output "$OUTPUT"
```

Run the pair assessment separately from other Docker trials. The pair is
checked again after the comparison. Exit 0 requires the exact
expected removals and no new matches. Inspect `pair.json`, the retained raw
reports and all remaining findings. Exit 2 signals an unexpected change.
Exit 1 blocks assessment, including for unavailable or stale inputs. No
exit status grants release approval. A scan must be less than 24 hours old
and its database less than 48 hours old.

The wrapper allows up to 2 GiB of logical image size and enforces the
scanner's 1 GiB limit on the exported file. Docker can retain compressed
layers. If a temporary container exits between listing and inspecting,
replay discards the failed read and tries one complete inventory again.
Missing or mismatched rows still fail. Keep the final consumer check.

## Follow-up candidates, isolated checks only

The 02:45 UTC inventory produced 21 exact candidate pairs covering 64
containers. The paired scans found 958 package occurrences before and 640
after. The 318 removals were 129 high, 126 medium and 63 low. No new matches
appeared. The 22 images with mixed review states remain separate. The
candidate scanner used Trivy 0.75.0 with the reviewed December 20 snapshot.
The fleet queue uses a different engine and still requires its own review.

All 47 Nginx candidate configurations passed `nginx -t` with networking
disabled, including the 42 consumers of the shared gateway parent. Only
verified repository configuration files were copied, with synthetic local
names and an empty socket directory for the onion gateway. This checks
configuration syntax. Service journeys, shared release approval, rollout
and public checks remain separate.

The [Kittygram follow-up](../source-patches.md#kittygram-recovery-after-provider-pauses-december-21)
passed the eight Lua suites and the isolated template and cache tests.
The [Structables candidate](../../deployment/structables/README.md)
reproduced the timeout on the old image and passed the same test under
two slow readers. The package sequence for that candidate starts at
`8472043fe2d9`, applies the reviewed Alpine 3.24 BusyBox r35 layer
`5b196d3d5af7`, then the SQLite 3.54.1-r1 layer `6aa46a15da96` using
`Dockerfile.sqlite-libs` with user `65532:65532`. The capacity layer
preserves those updates. Structables is outside the 21-pair totals.

The private evidence directory is `repair-20261221-0313` under the maintenance
directory. See `verified-comparisons.json`, `nginx-results.json` with the
successful `nginx-onion.json` retry, `k-native.log`, `s-unit`,
`s-concurrent`, `k-delta/` and `s-final-delta/`. Retain the previous image,
configuration and corresponding source for rollback. These results grant
no deployment permission.

## Kittygram and Structables release

After operator approval, `3d71111` pinned the two application images tested
in `11b4487`. At 03:57 UTC, the installer replaced only Kittygram and
Structables. The other 179 running containers kept their IDs, including
Kittygram's cache and gateway. All 95 configured health checks passed.
At this point the 21 shared BusyBox candidates were still staged.
Their subsequent rollout is recorded below.

The public checks used six of eight approved HTTPS GETs. Both homepages
and both source downloads returned 200. The archive checksums matched.
The Structables project returned eight steps. A step image had the expected
JPEG header and content type. Kittygram's homepage linked the new archive. No Instagram
lookup was made. Keep the degraded notice until real post delivery recovers.

The same offline snapshot found zero package matches in the running
Kittygram image (58 packages) and Structables image (43 packages).
The older Structables image had 19 matches. The fleet queue is separate.

Private receipts and previous files are under
`/var/lib/utilibre-maintenance/activate-readers-20261221-0353/`.
Use the `k-` and `s-` release receipts, running-image assessments,
previous archives and old Compose files for review. The final Structables
archive differs from the staged archive only in its Compose image pin.
For a rollback, verify the previous image and source checksums, restore the
matching source offer and pin, then recreate just the affected service
using its original Compose project and environment file. Recheck the
local health, source and network boundaries. Leave the cache intact.

## Fleet scanning

The fleet scanner also supports an explicit `--offline` run under the normal
security-review lock with an existing `TRIVY_CACHE_DIR` and private `TMPDIR`.
This updates the private fleet report. It skips both database refresh and
registry fallback. Rebuild the queue with `build-queue.mjs` after the run,
including incomplete scans, so unverified targets remain visible. Use the
separate assessment adapter above for candidate images.

## Expiring reviews

The [MongoDB advisory](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c)
describes the direct connection workaround. Gathio's startup guard rejects
SRV connections. A conditional review checks the exact reviewed container,
read-only image and internal network again on queue rebuild. Recreating the
container requires a fresh review even with an unchanged image.

[Debian lists the installed kernel as vulnerable](https://security-tracker.debian.org/tracker/CVE-2026-143060).
The host does not operate a kernel SMB server. The conditional kernel
review requires the reviewed boot, matching policy files, an unloaded
ksmbd module, blocked normal loading and no host TCP listeners on 139 or
445. A privileged override remains possible. Track a vendor fix separately.
[Userspace headers](https://packages.debian.org/trixie/linux-libc-dev) are
assessed independently of the running kernel.

These checks validate existing, time-limited decisions only. They cannot
grant or renew a review. Changed or missing evidence reopens it at queue
rebuild. No live security probe, service change or notification is part of
the review checks.

## Alpine rollout and follow-up

The six releases from `b83965b` through `ac6721c` replaced 88 containers.
The inventory below uses the 02:45 UTC baseline, which predates the
Kittygram and Structables release. The earlier Structables replacement
is included in the mixed group and excluded from the 88.

| Original image group | Fully replaced | Partly replaced | Held | Containers replaced in these waves |
|---|---:|---:|---:|---:|
| 21 staged | 17 | 0 | 4 | 60 |
| 22 individually reviewed | 19 | 1 | 2 | 28 |

Freetar and Wikimore also received the SQLite layer. For PostgreSQL the
engine binaries matched their predecessors. Each of the 11 database
containers had a native backup and an isolated logical restore test.
Those tests omitted ownership and ACLs. Retain the separate role backups.
Unfurl was rolled back and verified after its first readiness check.
The retry passed after waiting for the scheduled health check.

Eleven consumers retained their original images. Seven require a plan to
preserve volatile state. For the other four, inspect the startup migrations
and rehearse recovery before seeking approval. Preserve existing service
boundaries. Check all consumers again before changing a shared image.
Regenerate the plan from a current scan and repeat candidate checks when
inputs or assessment freshness change. Never apply an old batch wholesale.

The 04:47 UTC offline scan checked all 118 images, 109 source inputs and
the host. All 181 containers matched the scanned inventory and all 95
configured health checks passed. The 36 permitted public checks used
ordinary local pages or static files. They all returned HTTP 200.
Public HTTP success does not establish that an upstream service is working.
Use the [Kittygram delivery observations](../seo-growth.md) for that service.

The private evidence directory under the maintenance root is
`fleet-20261221-0403/`. Use the 71 successful receipts under `wave1/`
through `wave6/`, the Unfurl rollback receipt, `held/checked.json`,
`pg.log`, `public-get.jsonl`, `final-security.json` and
`final-security-queue.json`. The operator report and container CSV
record the scope and evidence hashes. Keep backups and private evidence
off the public site. A decision only applies to its recorded scope until
expiry. The queue retains raw matches independently of decisions.

## Follow-up at 05:39 UTC

The subsequent releases replaced six containers. The two empty stores
and three PHP runtimes are pinned in `1ff0c99`. The GotHub reader is pinned
in `d487832`. Commit `8f31a31` adds local diagnostics and package evidence
checks. Of 181 running containers, all 95 with Docker health checks were
healthy. The other 86 have no Docker health result. No production migration
or cache purge was performed.

### Replay and verification

* Use the [PHP December instructions](../../deployment/maintenance/php-20261022/README.md)
  and the exact source and package hashes. RSS-Bridge moved to PHP 8.2.37.
  Wallabag and FreshRSS moved to 8.4.29. The three paired scans removed
  795 matches with no new matches. The isolated applications passed. A
  second preparation verified the same outputs without rebuilding.
* The [empty store check](../../deployment/maintenance/alpine-final/empty-store.mjs)
  pauses writes for a bounded interval and checks all logical databases
  twice. It stops only an unchanged empty store. Test the exact old and
  new servers with the nonempty and concurrent writer cases before use.
  Do not stop a populated store or clear it to make this check pass.
  Addy Redis and Penpot Valkey passed. Five memory-backed services and
  four applications whose startup can change persistent data remain held.
* For GotHub, start with the [p4 replay](follow-up-2026-12-16.md#gothub-p4-replay)
  and its corresponding source offer. Apply the December 20 Alpine
  BusyBox revision for 3.23 as a final layer. Check both the running
  binary digest and the source archive digest. The image tag alone does
  not identify the compiled dependencies. The final image ID is
  `sha256:f5ef0b023ecfb0b243bb4d9356678c945442e2dc96c0e931721cd588cf7f5240`.
  The final paired scan and the fleet scan found zero matches on that image.
  Preserve the previous Compose pin, image and source offer together.
  A rollback requires restoring all three. Check the source download, CSS,
  indexing exclusion and About page through the local gateway.

Run the additional GotHub test on a Linux Docker worker with Python 3,
OpenSSL, iproute2 and nsenter. Set TMPDIR to a private task directory
under /var/tmp/codex. Supply an operator-controlled public IPv4 address
to simulate. The test only adds this address to loopback inside a disposable
network namespace after confirming that it is separate and has no external
interface. The TLS key stays in the test directory and is deleted on exit.

```sh
python3 deployment/maintenance/gothub-20261216/check-reader.py \
  "${IMAGE_ID:?}" "${SIMULATED_OPERATOR_IPV4:?}"
```

This exercises repository details, README, file listing, raw file and
missing-repository handling with local responses. Keep the existing
loopback browser checks for styles and mobile layout. Neither check
establishes live provider availability.

### Interpreting the review

The offline scan completed at 05:39:21 UTC. It checked 118 images, 109
source inputs and 511 host packages. After the last review at 05:42 UTC,
15,226 raw package and target matches remained, down by 849. The open
queue fell by 1,917 to 8,645, including 643 high records. The 41 raw
critical matches retain 31 mitigations and 10 exclusions. These are
time-limited decisions and must be reassessed on change or expiry.

The [binary scope helper](../../deployment/maintenance/review-binary-scope.mjs)
supplies evidence for a reviewer. Match every consuming role to the
current scan, inspect the package manifest and symlinks, and verify
the actual payload. Keep the provider open when a sibling omits the
affected component. In particular, two [Kerberos KDC](https://github.com/krb5/krb5/commit/cfe13f2)
[changes](https://github.com/krb5/krb5/commit/3b1a94f) concern the daemon.
The [realm traversal](https://github.com/krb5/krb5/commit/eddd55a)
and [local authorization](https://github.com/krb5/krb5/commit/944dcae)
changes concern libkrb5. The [SQLite recovery issue](https://security-tracker.debian.org/tracker/CVE-2026-119586)
concerns the shell. The check never writes a decision.

The private evidence directory is `fix-20261221-0458/` under the maintenance
root. See `php/` and `gh/` for release receipts, `components.json`,
`bindings.json`, `nginx.json`, `evidence/` and `curl-backports.json`
for the scoped reviews. Use `gh/final-security.json` and
`gh/final-security-queue.json` for the latest results. Keep earlier scans
as historical evidence.

## Pollaris release and subsequent reviews, 06:23 UTC scan

Revision `49e8271` replaced SQLite 3.53.4-r0 with 3.54.1-r1 in the
Pollaris PHP web and scheduler images. Both running processes mapped the
new library. The database and gateway retained their original container
identities. The web service was briefly unavailable while the worker was
stopping. The operator started the already-created replacement web container
during the wait. The normal release checks then passed. For a future
cutover, bring the new web process to readiness before waiting for a worker
to drain. Check that the two versions may run together first.

### Offline reproduction

Use a private working directory on disk under `/var/tmp/codex/`. Keep
`TMPDIR` inside it. Supply the previously authenticated Alpine 3.23 x86_64
`sqlite-libs-3.54.1-r1.apk` alone in `$PACKAGES`. The Dockerfile checks the
archive hash, signature, original package state and PHP SQLite behavior.
The local parent reference must resolve to the pinned ID. Preload the
PostgreSQL fixture image from the existing Pollaris test. Choose fresh
local tags for both builds. Run one build at a time.

```sh
set -eu
tools=deployment/maintenance/alpine-final
base=utilibre-busybox:20261220-eb5cb96dd7df
test "$(docker image inspect --format '{{.Id}}' "$base")" = \
  sha256:6f66e6118c5935beb05e37d74f7b9840025ba62edf3301ff0c397b4d50ee43db
: "${PACKAGES:?}" "${TMPDIR:?}"
out=$(mktemp -d "$TMPDIR/pollaris.XXXXXXXX")
tag=utilibre-pollaris:replay-$(basename "$out")
for n in 1 2
do
  free -g
  test "$(free -g | awk '/Mem:/{ print $7 }')" -ge 8
  docker build --network none --pull=false --no-cache \
    -f "$tools/Dockerfile.sqlite-libs" --build-arg "PARENT=$base" \
    --build-arg RUNTIME_USER=82:82 -t "$tag-$n" "$PACKAGES"
done
python3 "$tools/verify-pollaris.py" "$tag-1" "$tag-2" > "$out/build.json"
node deployment/maintenance/php-20261022/check-pollaris.mjs --sqlite-20261221 "$out"
```

The two local builds had different image IDs. PHP-FPM, application and
configuration file hashes, package versions and the replacement library
matched across both. The native test uses two browser sessions, a
disposable PostgreSQL database and synthetic data for creation, guest
voting, export, management-token rejection, deletion and worker startup.
Both runs recorded zero external browser requests. Keep the paired image
assessment and approval steps separate.

### Debian and Ubuntu candidate checks

The [shadow package planner](../../deployment/maintenance/shadow-20261216/prepare.py)
now accepts three Ubuntu Noble manifests alongside the existing Debian
inputs. Reuse the [unprivileged offline procedure](follow-up-2026-12-16.md)
with the vendor-specific signed indexes and the two exact package files.
Noble uses `login` and `passwd` from `noble-security`. Trixie uses
`login.defs` and `passwd`. Recheck signature, freshness, architecture,
package versions and digests before each new preparation.

After scanning each complete image with the same offline assessment
snapshot, run the following command using the exact parent OCI manifest.
It checks both raw reports against the existing adapter and rejects
additional changes or missing matches. A continuing finding must retain
every field apart from the two pinned packages' installed versions.

```sh
trial=deployment/maintenance/shadow-20261216
python3 "$trial/check_pair.py" "$MANIFEST" \
    "$BEFORE/assessment.json" "$AFTER/assessment.json"
(cd "$trial" && python3 -m unittest -q)
```

The printed candidate config digest must match the candidate manifest's
config descriptor. A multi-platform index ID can differ. Independently
check archive payloads, package inventory, application behavior, review
decisions and rollback. This comparison cannot approve a release.

| Isolated candidate | Raw before → after | Additional evidence |
| --- | ---: | --- |
| Redlib | 53 → 51 | Version check only. No Reddit requests. |
| Mumble | 219 → 217 | SQLite restore, silent encrypted loopback, rollback and reopen |
| Addy database | 121 → 119 | Backup restore, TLS, logical equality, rollback and reopen |
| 13ft | 204 → 202 | Six mocked fetch tests |
| Unfurl | 204 → 202 | Loopback redirects, header-only requests and request bound |
| Priviblur | 447 → 445 | 57 routes loaded. No Tumblr traffic. |
| BreezeWiki | 581 → 579 | Loopback homepage and identical rendered text image |

All seven remain staged. Before activation, confirm service-specific live
checks, preserve the namespace firewall supervisors for 13ft and Unfurl,
and review each replacement image's inherited components. Priviblur must
keep its existing cache. Keep the Redlib authentication step and any real
Mumble sessions or Addy connections within an explicitly approved budget.

### Reconciliation

The refreshed queue contains 15,215 raw rows. The Pollaris replacement
removed 11 matches, including four high matches. One of those four already
had a component exclusion, so only three open high rows disappeared.
Another 230 rows received seven-day decisions, including 83 high rows.
The open count is 8,405 (557 high, 4,009 medium, 3,447 low, 392 unknown).
The 41 raw critical matches remain under 31 mitigations and 10 exclusions.
No candidate savings are included.

The private evidence directory is `patches-20261221-0557/` under the
maintenance root. Compare `before.json`, `postscan-raw.json`, `postscan.json`
and `final-security-queue.json`. Check `reviews.json` and `reviews-2.json`
against `penpot/checked.json`, `gnupg/evidence.json`, `npm/proof.json`,
`otphp-closure-review.json`, `ncurses-evidence.json` and `perl.json`.
Inspect `pollaris/replay/` for the repeat test and each staged role's
`verified.json` and `pair.json` for the image comparisons. The full queue
gate remains open until the outstanding items receive review.

## Follow-up at 23:46 UTC

The refreshed offline scan covered 118 images, 109 declared source inputs
and the host. The 181 running containers included 95 with passing Docker
health checks and 86 without them. The database timestamp was 07:15 UTC.
There were no public endpoint checks in this follow-up.

### Deployment and remaining work

Six of the seven previously staged candidates went live. See `cf63ef7`
and `d40d610` together for the final pins. Mumble kept its previous
image because five established connections were still present. Recheck
for an idle window before cutover. Its SQLite backup, restore, rollback,
reopen and silent transport tests passed in isolation.

| Target | Paired matches | Verification |
| --- | ---: | --- |
| 13ft | 213 → 211 | Local response and firewall boundary |
| Unfurl | 213 → 211 | Listener readiness, one startup request and boundary checks |
| Priviblur | 456 → 454 | Local robots response with the existing cache retained |
| BreezeWiki | 590 → 588 | Local homepage |
| Redlib | 53 → 51 | Version and local settings with normal startup authentication |
| Addy database | 121 → 119 | Restore and rollback rehearsal, schema and mount checks, TLS 1.2 and 1.3, read-only application query |
| Mumble, held | 219 → 217 | No live sessions opened |
| Family Chess, staged | 213 → 211 | Native fixture |
| Forms, staged | 298 → 296 | In-memory SQLite and SVG rendering only |
| Beaver Habit Tracker, staged | 215 → 213 | Isolated root returned 307 |
| TRIP, staged | 216 → 214 | Isolated root returned 200 |

Each pair used one frozen scanner snapshot. Validate the parent manifest
and candidate configuration as described above. No new advisory and
package pair appeared. The four additional staging trials used disposable
storage. Check persistence, startup behavior, rollback, scan freshness
and the live request budget before activating a candidate. The Redlib
settings check did not exercise Reddit content. No production migration
or cache purge was performed.

### Native evidence and review

Use the read-only XML checker on the maintenance host with the current
completed queue, Docker inspection access and read access to the named
containers' package files. The first invocation measures open rows. The
second measures eligible unconditional mitigations within 24 hours of
expiry. Neither changes the queue or extends a deadline.

```sh
tool=deployment/maintenance/native-final/xml-payload.mjs
node --test deployment/maintenance/native-final/xml-payload.test.mjs
node "$tool"
node "$tool" --recheck-due
```

Check the output against the authenticated package and source records
before making any decision. The tool checks the narrow and wide Expat
providers and the private Penpot libxml2 copies where applicable. These
are file measurements. They cannot establish which library a process
has mapped or whether an unrelated advisory is fixed.

The six replacements removed 12 raw high matches. Four were already
excluded by component, leaving eight previously open rows removed by
the software changes. Newly generated keys were reviewed against
the new artifacts. Matching version strings alone were insufficient.
The review retained earlier expiry limits for unchanged components
and left 136 previously reviewed rows open, including 135 prior risk
decisions. A change of image never grants a fresh risk acceptance.

| Queue | Critical | High | Medium | Low | Unknown | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Raw before | 41 | 2,299 | 6,522 | 5,776 | 880 | 15,518 |
| Raw after | 41 | 2,287 | 6,522 | 5,776 | 880 | 15,506 |
| Open before | 0 | 556 | 3,995 | 3,468 | 689 | 8,708 |
| Open after | 0 | 397 | 3,975 | 3,534 | 689 | 8,595 |

All 41 raw critical matches remain visible under 31 mitigations and
10 exclusions. Two FreshRSS critical mitigations and 25 expiring XML
mitigations received fresh evidence. Another 36 high decisions are due
December 22. Of the 397 open highs, 72 have a scanner-listed fix.
The full review gate still fails.

Private evidence is under `continue-20261221-2309/` in the maintenance
directory. Compare `before.json`, `after-raw.json`, `after-scan.json` and
`final-security-queue.json`. Inspect `shadow/`, `current/`, `stage/` and
`all-bindings.json` for release and candidate checks. The three
`reviews*.json` files link exact keys to evidence. See `bindings.json`,
`xml-active.json`, `xml-due.json`, `fresh-xml.json`, `native-source.json`,
`xlib-active.json`, `headers.json`, `dpkg-runtime.json`, `pip-active.json`,
`evidence/setuptools-successor-payload.json`, `kerberos.json`,
`git-recheck.json` and `gzip-active.json`.

Git and gzip relied on retained package inventories because the old
binary archives were absent. MIT Kerberos used the previous signature
evidence, a fresh source download matching the pinned digest, build
metadata, native payloads and 15 isolated checks. The current sqv policy
rejected the historical key certification. No policy override was used.
