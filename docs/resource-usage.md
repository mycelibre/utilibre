# Resource usage and operating limits

## Root disk headroom — 17 December 2026

The operating target is **100 GiB available**. The December cleanup and
restore tests are in the [December recovery record](records/space-recovery-2026-12-17.md).
The [November recovery record](records/space-recovery-2026-11-23.md) describes
the earlier work and separate Proxmox pool measurements.
The 15 GiB temporary-data disk is separate and cannot absorb root build work.

The aggregate performance history shows free space falling from about 22.5 GiB
on November 17 to 20.0 GiB on November 21, then to 8.5 GiB during the
November 22 maintenance work. That large one-day change makes the old
10–15 GiB alert too late. The existing five-minute monitor and performance
report now flag root space below **60 GiB**. The existing weekly digest includes
free space and its change since the previous digest; neither change adds a
notification schedule or collects visitor activity.

The weekly `utilibre-disk-reclaim.timer` first bounds official SearXNG image
history. `python3 scripts/reclaim-searxng-images.py` is read-only by default;
the installed unit uses `--apply`. It protects images referenced by any
container, configured pins and repair records, the three newest images, and
images younger than 14 days. It does not pull images or restart search. An
older image needed for a historical rollback may require the encrypted OCI
archive described in the recovery record or a fresh registry pull. The same
unit reclaims build cache only below **80 GiB**. It keeps recent builds,
cache mounts, frontend records and internal records. The routine pass covers
unshared regular records of at least 50 MiB idle for 12 hours. It can also
release immutable regular BuildKit records idle for at least 72 hours after
excluding ancestors of retained records. A build may take longer after cleanup.
Read the measured filesystem change in the private reports under
`/opt/utilibre/reports/disk-headroom-20261009`. Logical layer totals include
shared data and can substantially overstate the disk gain.

The last step copies eligible historical decision and queue reports to
encrypted storage and verifies an isolated download. The weekly task never
removes the original reports. Keep offloading and local retirement separate.
See the [selection and recovery instructions](records/space-recovery-2026-12-17.md).

After a build or upgrade, check the available space and the exact new image,
BuildKit and maintenance-workspace allocations. Keep current release inputs
and a compatible rollback. Use the reviewed cache cleanup helpers for
regenerable dependencies. Archive older candidates to the encrypted Storage
Box, verify a restore and file comparison, then remove only paths with no
running use or maintained recipe reference. The off-host copy is recovery
evidence, not extra root capacity until the local copy is actually removed.
Do not schedule blanket image, volume, backup, source or scanner-database
pruning: many of those inputs are still needed for reproducible fixes or saved
account work. Recheck the aggregate trend and the largest allocations in the
weekly maintenance review, particularly after several releases in one day.

## Earlier root disk attribution and bounded cleanup — 23 November 2026

The 330 GiB root filesystem had about **8.5 GiB free** (98% used) at the start
of this pass. These measured directories explain most of the pressure; their
values are not additive because Docker/containerd layers and maintenance
artifacts can overlap in accounting:

| Area | Measured size | What it includes |
| --- | ---: | --- |
| `/var/lib/containerd` | 164 GiB | Unpacked image snapshots and content blobs for running services and retained versions. |
| `/var/lib/utilibre-maintenance` | 75 GiB | Security build inputs, candidates, reports and replay evidence. |
| `/opt/utilibre` | 45 GiB | Application source/build trees, public static assets, reports and community backups. |
| `/var/lib/docker` | 40 GiB | Docker image metadata/layers and build-related storage. |
| `/var/cache` | 3.5 GiB | Mainly the active security scanner's advisory database. |
| `/var/log` | 1.5 GiB before the change | Mainly systemd journal files. |

The separate **15 GiB** backup-excluded disk at `/opt/utilibre/temporary` is
for bounded temporary application data; it is not additional root headroom.
Docker reported 1,659 image records, of which 125 were active, and about
49 GiB *logically* reclaimable. That estimate includes shared layers and
retained rollback artifacts; it is not a safe deletion list or a prediction
of physical savings.

The host journald drop-in at
`deployment/maintenance/security-20261122/80-utilibre-journald.conf` caps
system journal storage at 512 MiB and disables terminal forwarding for the
reviewed CVE. After a journald-only restart and rotation, measured journal
use was 497 MiB, down from about 1.4 GiB; a synthetic log write/read and
service-active check passed. The existing `scripts/reclaim-build-cache.mjs`
removed nine exact, unshared, unused BuildKit records. Docker reported
**1.39 GB actually reclaimed**, and the script verified that images and
containers were preserved. Root now has about **10.7 GiB available** (97%
used). No app, backup, user file, image or volume was removed or restarted.
The image-retirement dry run timed out without deleting anything. Large
maintenance directories and older images remain until their replay and
rollback roles can be checked individually; no blanket pruning is scheduled.

## Root disk expanded to 200 GiB — 12 October 2026

At 12:49 UTC Proxmox already exposed a **200 GiB** main virtual disk, while
partition 1 and ext4 still used the earlier 170 GiB allocation. After a dry run
and native GPT-sector backup, `growpart /dev/sda 1` and `resize2fs /dev/sda1`
completed online. Root reports **197 GiB usable, 152 GiB used, 38 GiB available,
81% used**, versus 8.8 GiB available / 95% used before the expansion. These are
point-in-time measurements, not reserved capacity.

Root start sector, partition/disk UUIDs and both boot partitions are unchanged.
The filesystem now has 52,396,027 4 KiB blocks. The separate **15 GiB** temporary
disk at `/opt/utilibre/temporary` is untouched, including its existing allocation
and backup policy. No reboot, service stop, purchase or deletion was needed.
GPT metadata is retained privately at
`/var/lib/utilibre-maintenance/disk-expand-20261012/`; it is not a data backup.
Never restore the smaller partition table over the expanded filesystem or shrink
this mounted filesystem as a rollback.

The recurring udev warning was separately traced to the root user's 128 inotify
descriptors, matching the host's 128-instance cap. The bounded host setting in
`deployment/maintenance/host-final/99-utilibre-inotify.conf` raises that cap to
512. It does not allocate those instances in advance, raise the existing
watch/event limits, remove any watcher, or restart applications.

## Earlier root expansion to 170 GiB — 12 October 2026

The operator had enlarged VM 144's `scsi0` device from 150 to 170 GiB. A dry run
confirmed 20 GiB of contiguous free space after root; partition 1 and mounted ext4
were grown online. Root reported **168 GiB total, 134 GiB used, 28 GiB available,
84% used**, immediately after expansion. No service stop/reboot or deletion was
needed. Root start/UUID and both boot partitions are unchanged; `sfdisk --verify`
passed. The separate 15 GiB temporary-data disk was not resized or changed.
After the maintenance builds/source packaging, about **24 GiB remained free**;
the operating floor is still 8 GiB. Build artifacts and recovery images remain.

Private before/after metadata and GPT backup:
`/opt/utilibre/reports/root-growth-20261012-Dh8zLT/`. The filesystem has 44,531,707
4 KiB blocks. The GPT backup is not a data backup: never restore the smaller
partition table over this expanded filesystem. This closes the low-headroom
blocker for the current bounded maintenance builds, not a promise of unlimited
future storage or permission to remove recovery images.

## Root disk expanded — 10 October 2026

The virtual disk already exposed 150 GiB, but root still occupied about 130 GiB.
After `growpart -N /dev/sda 1` confirmed the layout, saved GPT metadata to
`/opt/utilibre/reports/disk-growth-HkTX8V/sda-before.gpt`, grew partition 1 and
expanded mounted ext4 using `resize2fs /dev/sda1`. Root start sector 262144,
both boot partitions and identifiers were preserved. `sfdisk --verify` passed;
the filesystem now has 39,288,827 4 KiB blocks. `df -h /` changed from 128G /
13G available / 90% used to **148G / 32G available / 78% used**. No reboot,
service stop, new purchase or deletion was required. A udev inotify warning
occurred, but the kernel partition size and filesystem expansion completed.
The GPT file is metadata, not a data backup; **never restore the smaller
partition table over the expanded filesystem**. Shrinking needs an offline plan.

At the same check, `free -h` reported **34 GiB RAM, 12 GiB used, 21 GiB
available**, about 20 GiB buff/cache and zero of 4 GiB swap in use. Buff/cache
and available overlap: do not add them or report cache as unreclaimable memory.
This point-in-time measurement is not proof of peak-load capacity. Online
growth follows the [resize2fs manual](https://manpages.ubuntu.com/manpages/noble/man8/resize2fs.8.html).

## Reviewed image retirement — October 10, 2026

The owner authorized trimming obsolete images while preserving running software
and recovery options. `scripts/cleanup-reviewed-images.mjs` records a dry-run
plan with exact image IDs, then rechecks references before applying it. This is
a finite reviewed batch, **not an enabled periodic prune policy**.

Removed **77** older images across twelve reviewed image families. Preserved
current and documented previous releases, all images used by running **or stopped**
containers, and image references found in deployment/build configuration. Other
families, untagged upstream digests, build images, security-repair candidates and
images with unclear recovery roles were outside this deletion batch. The root
Compose default also retains its older portal tag; this is deliberately more
conservative than simply keeping the newest two tags of every repository.

Actual filesystem space recovered was **5.12 GiB**, from about **8.22 to 13.34 GiB**
available. All 175 container IDs/image references/running states/start times were
unchanged, including the 164 running containers. Every protected image remained.
No containers, volumes, user files, source archives, configurations, backup
generations or service routes were removed or restarted. The off-host backup
timer remains active. This inventory check is not a new end-to-end app audit.

The private exact-ID plan and completed result are at
`/opt/utilibre/reports/image-cleanup-3d8aLT/{plan,result}.json`. Removed images
are no longer available for instant local rollback; older versions require a
rebuild from their historical recipes/inputs (upstream availability still matters).
The retained current rollback pairs in the script supersede earlier historical
notes claiming all older images are still installed. BreezeWiki's retained
versions still have their documented media limitations; preservation does not
establish a fully working frontend. WBO was not restarted or disturbed.

Removal used explicit tags mapped to reviewed full IDs with native
[`docker image rm --no-prune`](https://docs.docker.com/reference/cli/docker/image/rm/),
without `--force`, broad image pruning, volume pruning or service recreation.
Docker's shared layer estimates were not presented as actual disk savings.

## Disk attribution and dependency cleanup — October 10, 18:19 UTC

Before this pass the 128 GiB root filesystem had about **3.7 GiB available**
(98% used), below the native backup jobs' 5 GiB floor. Read-only `du -x` and
Docker disk reports identified these principal consumers:

| Area | Observed use before cleanup | Interpretation |
| --- | --- | --- |
| Containerd image/layer storage | about 73 GiB | About 16 GiB compressed content plus 58 GiB unpacked snapshots, rounded. Includes active software, previous releases and build layers, not just saved user data. |
| Three application source workspaces | about 19 GiB | `/opt/utilibre/src`, `community-src`, `expanded-src`; substantial generated dependencies, but also live bind-mounted CryptPad source and Whisper assets that must remain. |
| Local static packs and source offers | about 2.8 GiB | `pack-static` and `toolbox-public`; includes required application assets and licensing/source distributions. |
| Operator reports | about 1.7 GiB | Build/test/recovery evidence; not removed in this pass. |
| Root tooling and caches | about 7.5 GiB | Includes coding/test tools and browser binaries; not application documents. |

Docker separately reported 293 images, 110 active image records, 62.98 GB of
image data and 22.51 GB reclaimable, plus 18.09 GB build cache with 4.379 GB
reclaimable. **Do not add these numbers to the table:** shared image/cache layers
overlap and Docker GB differs from `du` GiB. Some unused images are rollback
versions; none was removed. Examples of large active images were Penpot's
exporter (2.78 GiB), Uptime Kuma (2.32 GiB) and Authentik (1.79 GiB). These sizes
are software bundles, not measurements of visitor data.

The existing bounded BuildKit cleanup selected 14 candidates but Docker freed
**0 bytes**. Its estimated 2.01 GiB was not reported as an actual saving.
Instead, six exact generated `node_modules` directories were removed under
`/opt/utilibre/src`: BentoPDF, ChartDB, drawDB, Chitchatter, Super Productivity,
and Sketchforge. Each had an existing package manifest/lockfile, no tracked
dependency contents, no container bind-mount overlap, and no process cwd/exe
conflict in the preflight. Source, locks, built output, models, images, data,
backups and running services were preserved. Dependencies can be reinstalled
from the respective pinned lockfile before another build; the removed folders
are not a restorable copy of their former installed contents.

Root free space rose to **8.3 GiB**, approximately **4.7 GiB reclaimed**, with
94% used. All 164 containers remained running; no unhealthy container or failed
systemd unit was reported after cleanup. This is not a fresh app-workflow test.
The Storage Box job then passed its free-space gate, uploaded all 24 backup
groups, applied the approved remote retention and passed another download/
isolated identity-restore test. See [backups](backups.md).

GitHub is not a whole-VM backup: private configuration, secrets, encryption
keys, databases and server files need their own recovery source. Rebuilding
images also depends on upstream availability and the pinned build inputs.
Retained images accelerate recovery/rollback; deleting old images requires a
separate reviewed keep-set, not a broad `docker system prune -a`. No complete
bare-VM rebuild or restoration of the separate Caddy VM was tested here.

## Bounded disk cleanup — October 10, 2026

Available root-filesystem space increased from about **5.0 GiB to 9.4 GiB**
(96% to 93% used). Removed only regenerable caches: selected unshared, reclaimable
BuildKit records via `scripts/reclaim-build-cache.mjs --apply` (Docker reported
1.652 GB reclaimed), root npm's download cache (about 2.9 GiB) and downloaded apt
package archives (about 168 MiB). Net filesystem measurements also include
ongoing writes and the 24.8 MB Restic installation, so these figures are not an
exact additive ledger. A pip-cache purge could not run because pip is absent;
that cache was left alone.

No container, image (including inactive rollback images), volume, installed
package, application file, source tree, user document, backup generation or log
retention policy was removed/changed. All 164 running containers remained up
with no unhealthy status reported; no systemd unit was failed at the final check.
This was not a complete end-to-end service retest. npm/build/package downloads
may need fetching again for later builds. Cache cleanup is not a storage-growth
solution, and 93% used still warrants caution.

Native [encrypted Storage Box backup preparation](../deployment/storagebox/README.md)
does not expand this filesystem. No application state has moved off-host.

For the current 16-vCPU VM, measured portal CPU improvement and serving limits,
see the [October 8 capacity report](records/capacity-2026-10-08.md). Older observations
below are historical snapshots.

Per-service CPU/quota/throttling, memory and synthetic-probe history is collected
by `utilibre-performance.timer`. Run `node scripts/performance-monitor.mjs report`
for the latest readings and local pressure flags. The capacity report records
retention, thresholds, workflow results and the targeted disk cleanup.

On 10 October the portal release exposed a Docker `ps`/`inspect` race when a
container disappeared between those calls. The collector now retries that exact
condition once with a fresh list, rejects partial inventories and reports bounded
errors without child-process output. Daemon/permission errors still fail the job.
Nine focused tests and a fresh `utilibre-performance.service` run pass. Existing
sampling, seven-calendar-day aggregate history and thresholds are unchanged.
Portal status refreshes independently cap simultaneous target probes at six;
their HTTP/TCP observations do not establish complete application functionality.

This document distinguishes measurements from configured ceilings. Quiet
container memory does not predict concurrent searches, Redlib media transfer,
feed refresh bursts, database growth, RSSHub route cost, or paste abuse.

The October 7 ZIP/chart/audio/paint additions each have a **configured** 128 MiB
serving limit and 0.5 CPU ceiling. Their processing cost is mainly on visitors'
devices; large images, audio and archives can exhaust browser memory. OmniTools
background removal now serves its model/runtime assets locally (about 344 MB
for all mirrored variants; the default model alone is about 88 MB). These
downloads add bandwidth and cache/disk use. No new concurrent-user capacity
claim follows from these limits; the measured baseline is in
[expanded operations](expanded-operations.md#capacity-baseline--october-7-2026).

The strategic reset removed several previously measured services. A fresh
post-removal baseline and controlled active measurements are required before a
broad announcement.

## Surviving historical observations

The following point observations were recorded on 2026-08-28 through
2026-09-03 while a larger stack was running. They are useful only as rough
working-memory context:

| Component | Observed memory | Qualification |
| --- | ---: | --- |
| Portal | about 18.6–22.4 MiB | Static delivery and status activity; old build |
| SearXNG | about 127.7–170.1 MiB | Quiet/post-search points, not a concurrency test |
| Root Valkey | about 8.1 MiB | Ephemeral limiter state |
| Anubis | 13.75 MiB at one active point | Not a settled idle mean |
| Redlib | about 5.6–15.2 MiB across startup and bounded checks | No representative concurrent media workload |
| FreshRSS | 27.9 MiB at one quiet point | No multi-user refresh benchmark |
| Internal RSSHub | 186.9 MiB at one quiet point | No intended-route concurrency test |
| PostgreSQL | 63.4 MiB at one quiet point | Larger former database set; not a growth forecast |
| Additional Valkey | 8.1 MiB at one quiet point | Ephemeral cache |
| PrivateBin | 45.3 MiB at one quiet point | No sustained creation/read test |

Do not add these values to infer a production minimum or present them as a
peak. Record new measurements after all retired containers, volumes, images,
and routes are out of the active topology.

## Current growth and load risks

### Portal

The portal has no database or task upload path. Its normal costs are static
assets, fixed config/status responses, and short internal health checks.
Unexpected growth usually indicates logs, repeated health fan-out, an image
build/cache issue, or traffic outside the intended edge boundary.

### SearXNG

Search fan-out creates outbound sockets and upstream latency. Image proxying
can dominate transfer even when HTML results are small. Limiter/cache state is
ephemeral; the SearXNG cache is re-creatable. Observe query rate, engine errors,
timeouts, image bytes, memory, and file-descriptor pressure without logging
queries.

### Redlib and Anubis

Redlib proxies Reddit images and video. Crawlers, hotlinking, large media, and
Range requests can make it the largest bandwidth consumer. Anubis increases
automation cost but does not reduce bytes for accepted traffic or stop a
volumetric attack. Observe aggregate challenge outcomes and per-host bytes;
stop the pair if traffic cannot be sustained or explained.

### FreshRSS and PostgreSQL

Persistent cost grows with users, feeds, retained items, favorites, labels,
refresh frequency, and database maintenance. A feed with large entries or
enclosures can create disproportionate CPU, storage, or transfer. Set user and
feed quotas before opening requests; measure refresh duration, failed origins,
database size, table/index growth, WAL, connections, and backup duration.

### Internal RSSHub and Valkey

Route complexity and source latency determine cost. RSSHub can consume
substantial memory even when quiet, and an expensive or unstable route can
generate repeated fetch/retry load. Keep intended routes operator-approved,
cache limits finite, request timeouts bounded, and the service private. Stock
RSSHub does not enforce that route set, so resource containment remains an
account-opening gate. The Valkey cache is re-creatable and should not be
backed up.

### PrivateBin

Persistent disk grows with ciphertext size and expiry. The application limits
individual pastes to roughly 2 MiB, disables file upload, defaults to one-day
expiry, and permits at most one week. Monitor total data size, inode use,
creation/read rates, purge success, and backup growth. Encryption does not make
storage free or abuse harmless.

## Disk and temporary storage

| Component | Persistent state | Temporary/re-creatable state |
| --- | --- | --- |
| Portal | None | Bounded tmpfs and immutable image layers |
| SearXNG | Re-creatable named cache volume | Bounded `/tmp`; cache may be rebuilt |
| Root Valkey | None | Memory/tmpfs; cleared on restart |
| Anubis | Challenge bbolt file and signing key | Bounded `/tmp`; logical expiry does not compact pages immediately |
| Redlib | None | Bounded `/tmp`; process-local upstream state |
| FreshRSS | Application data/extensions and PostgreSQL records | Application caches and temporary work |
| PostgreSQL | Database directory and WAL | Shared memory and temporary query work |
| RSSHub/additional Valkey | None intentionally | Memory/tmpfs cache, cleared on restart |
| PrivateBin | Ciphertext and metadata | Bounded temporary runtime paths |

Inspect attribution with `docker system df -v`, service-specific directory
sizes, and PostgreSQL size queries before deleting anything. Broad Docker or
filesystem prune commands can remove unrelated data and are not an operating
procedure.

## Monitoring without browser analytics

Prefer aggregate operational measurements:

- public-host request and byte totals without client/path/query labels;
- container CPU, memory, PIDs, restarts, and network I/O;
- host free disk, inode, RAM, swap, and OOM events;
- SearXNG engine errors and latency without query text;
- Redlib host bytes and Anubis challenge outcomes;
- FreshRSS refresh duration/failure counts and PostgreSQL size/connections;
- RSSHub route error counts without credentials; and
- PrivateBin store size, expiry purge success, and rate-limit events.

Do not enable access logs or visitor profiling merely to count use. If
aggregate metrics are retained, disclose them and keep their labels and
retention bounded.

Useful local checks include:

```sh
sh scripts/check-health.sh
sh scripts/verify-network.sh
docker stats --no-stream
docker system df -v
df -h /
df -i /
(cd deployment/utilibre && docker compose ps)
```

## Required post-reset measurements

Before broader announcement, record:

1. quiet CPU/RAM/PIDs after at least 15 minutes;
2. one English and one Spanish SearXNG search through the real edge;
3. one small Redlib page/media/Range request and cancellation through Anubis;
4. one controlled FreshRSS refresh using an ordinary feed and an intended
   RSSHub route, plus an isolated check of the unenforced route surface;
5. one PrivateBin create/read/delete and one expiry purge using nonsensitive
   test data;
6. database, persistent-directory, cache, log, and network counters before and
   after the checks;
7. bounded short concurrency that does not stress external sites; and
8. edge reachability plus rejection from unauthorized private and external
   hosts.

Revise ceilings and quotas only when measurements justify the change. If one
service approaches a host limit, remove its public route and stop it before
raising limits speculatively.
