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
