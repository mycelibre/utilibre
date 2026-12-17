# VM 144 disk recovery and recurring limits

## What changed on December 17

The root filesystem went from **82% to 70% used**. Available space rose
from **59.85 GiB to 94.93 GiB**, a measured gain of **35.08 GiB**. These
are guest filesystem measurements. They include the retirement of four
superseded images and 53 verified historical files. The cleanup also
released 1,743 BuildKit records across several checks. The record count fell
from 1,831 to 88. The largest batch released 1,595 records with zero unexpected
removals. No running or stopped container was removed. The virtual disk size,
ext4 reserve, application data, backup generations and active scanner cache
were preserved.

After root TRIM, all 181 running containers had start times preceding the
cleanup. All 95 configured health checks were healthy. No systemd unit was
failed. The private `result.json` in the recovery directory records the
counts and full snapshot IDs. The guest reported 106.4 GiB trimmed, which
includes space that was already free. Proxmox pool recovery is unverified.

BuildKit tracks dependencies between build steps. Removing a child refreshed
its parent's usage time on this VM, which stopped an age filter partway
through cleanup. The revised helper checks age on the intact graph and
excludes the ancestors of retained records. It compares a second filtered
preview by ID, usage, type and parents. Only after an exact match can it
release shared cache records using explicit ID and regular-type filters.
Images keep their own references. The after-check compares images,
containers and missing cache IDs. Failed checks require review.

## Weekly operation

The existing `utilibre-disk-reclaim.timer` runs on Sundays at 14:00 UTC with
up to 15 minutes of jitter. The existing weekly operator digest reports the
change in available space and the distance to the 100 GiB target. The
five-minute monitor retains the 60 GiB warning. This adds no mail schedule.

Use these previews from the repository root as the operator.

```sh
python3 -IB scripts/reclaim-searxng-images.py
node scripts/reclaim-build-cache.mjs --pressure-only
node scripts/reclaim-build-cache.mjs --recover
python3 -IB scripts/archive-maintenance-history.py
```

- The SearXNG selector protects container references, configured pins,
  repair records and recent history. It is the only scheduled image removal.
- Scheduled build cleanup starts below 80 GiB available. See the
  [cache limits](../resource-usage.md) for age and type restrictions.
  Manual `--recover` is separate and stops starting batches at 100 GiB.
  It selects immutable regular records idle for at least 24 hours.
  For an authorized run with no concurrent build or release, use
  `flock -n /run/utilibre-disk-reclaim.lock node scripts/reclaim-build-cache.mjs --recover --apply`.
  If an inventory changes, inspect the new state before trying again.
- The archive step accepts only root-owned dated
  `security-{decisions,queue}.pre-rescan-YYYYMMDD[a-z].json` files in
  `/var/lib/utilibre-maintenance`. The final letter is optional. They must be
  at least 14 days old and have a newer current report. It rejects symlinks,
  hard links and group or publicly writable files. Each run is limited to 16
  files and 256 MiB in total. The existing Storage Box wrapper uses the
  separate `maintenance-offload` tag outside native snapshot expiry.
  A verified receipt under `/opt/utilibre/reports/disk-headroom-20261009/archive`
  prevents repeated uploads. Check off-host capacity and receipts periodically.
  Archive creation leaves every original in place.

## Recovering reviewed material

The five one-time snapshot groups are recorded privately under
`/var/lib/utilibre-maintenance/root-space-20261217` on VM 144.

| Receipt prefix | Preserved material |
| --- | --- |
| `first` | Two superseded decision snapshots and four duplicate staged binaries |
| `second` | Sixteen duplicate staged binaries |
| `imagebatch` | Four superseded images with five tags, including both BreezeWiki tags |
| `evidence` | Twenty-seven historical assessment inputs |
| `frozen` | Two frozen December 4 advisory databases and their metadata |

Use the full ID in the corresponding `.snapshot` file. The `.paths` and
`.sha256` files describe original paths and checksums. On the recovery VM,
use a new empty private destination. This example verifies the first batch.

```sh
set -eu
umask 077
record=/var/lib/utilibre-maintenance/root-space-20261217/first
dest=$(mktemp -d "/var/tmp/codex/restore-$(date -u +%Y%m%d)-XXXXXXXX")
export TMPDIR="$dest"
sh deployment/storagebox/restic.sh restore "$(cat "$record.snapshot")" --target "$dest" --verify
(cd "$dest" && sed 's@  /@  @' "$record.sha256" | sha256sum --strict --check)
```

Inspect the restored material before reusing it. The image archive restores
under its original scratch path within the destination. Decompress and load
it only into a separate empty engine. Compare all IDs, tags, repository
digests and creation times with `old-images` before using it. The December
rehearsal used an isolated Docker engine without external networking and
started no workloads. No kernel or database rollback was attempted.

A future local retirement requires a fresh restore and comparison, plus
checks for active or stopped containers, mounts, open files, current reports,
maintained recipes and rollback references. Leave the local copy if any
check is ambiguous. Keep the receipt and restoration instructions. Clean
only the temporary verification directory when the review is complete.

After significant retirement, trim the guest root filesystem. On Proxmox
compare the volume's `used`, `referenced`, `usedbysnapshots` and
`refreservation` before and after the operation. Neither guest free bytes
nor the amount reported by TRIM directly measures reclaimed pool space.
