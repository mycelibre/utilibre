# Native mount and ACL repair — 12 October 2026

## Vendor compatibility prerequisite: 10 November 2026

`acl-vendor-compatibility.mjs` extends the existing ACL candidate work with
ordinary checks against the current immutable images. It uses the already
authenticated ACL 2.4.0 source/build, existing command runner limits, and a
finite [input manifest](acl-vendor-compatibility-inputs.json). It does not run
the historical vulnerability fixtures, change production, or record security
exceptions. `securityClosureAllowed` is deliberately false.

The final check passed **29 images before/after the test-library substitution**:
ordinary access/default ACL preservation through file copy, tar archive/reopen
and rename, plus rsync in the one image containing it. Both the old and new
CLI readers agree on the synthetic results. Every existing dynamic export is
preserved. The host's installed payload and exports also match; **the host was
not run with the candidate library**, and no Trixie-native package was prepared.
This is library compatibility evidence, not end-to-end application testing or
proof that existing callers use safe pathname handling.

From the recorded repository revision, with the exact private package/source
inputs already present, use a new output directory:

```sh
node --test deployment/maintenance/mount-acl-final/acl-vendor-compatibility.test.mjs
node deployment/maintenance/mount-acl-final/acl-vendor-compatibility.mjs \
  deployment/maintenance/mount-acl-final/acl-vendor-compatibility-inputs.json \
  /var/lib/utilibre-maintenance/security-20261110/acl-vendor-compatibility-new
```

The adapter rejects changed input hashes, unsupported versions, mutable image
tags, unsafe paths and an existing output directory. It performs no downloads.
Each disposable container has no network, a read-only root and input mounts,
UID/GID 65534, dropped capabilities, no-new-privileges, one CPU, 256 MiB RAM,
64 processes and a 16 MiB scratch filesystem. Each command has a 30-second
timeout and bounded captured output. Images are processed sequentially. A
target failure remains a failed aggregate result; other targets can continue.
Only the adapter's uniquely named test containers are removed on completion.

The first run failed before the operations because of fixture path/access
errors. Those diagnostics remain private. After correcting the test packaging,
a two-image preflight and all 29 image checks passed. Both complete runs have
matching normalized results. Changed package hashes reject before preparation;
an existing report cannot be overwritten. No failed initial run is described
as an application regression.

Private results are under
`/var/lib/utilibre-maintenance/security-20261110/acl-vendor-compatibility-verified/`.
The [current release record](../../../docs/records/security-maintenance-2026-11-10.md)
and its status JSON bind the evidence. **All 30 high ACL findings remain open**:
a compatible caller repair still needs verification. There is no activation
command in this adapter, and the earlier rejected custom repair/reproduction
path is not retried by these ordinary vendor compatibility checks.

## Current ACL boundary: 16 October 2026

`acl-current-assessment.mjs /private/new-report.json` checks the exact queued
library version/hash and selected isolation/caller-package fields in every
running role, without traversing mounted user data. It inspected 30 records
across 36 host/container locations, with no unverified locations. It closed
**zero** CVE-2026-54369 records: capability restrictions and absence of a CLI
are not proof that every library caller is safe.

The new report binds the earlier actual tar/rsync legacy-call observation by
hash and explicitly labels it historical, not rerun. Library replacement alone
remains insufficient; a supported caller migration with positive ACL/content
round trips and race-rejection tests is the missing repair. There is no new
production ACL update. Private evidence is
`/opt/utilibre/reports/high-acl-20261016.json`; see the
[full current disposition](../../../docs/records/security-high-review-2026-10-16.md).

The root maintainer released all eight Bookworm mount overlays on 12 October
2026, with exact-predecessor rollback and native/application checks. Ubuntu
mount is also live: Addy's database passed release at 18:34:27 UTC and Redlib
at 18:38:31 UTC. ACL 2.4.0 is a tested candidate only: it has
not replaced any live library or added utilities to production.

Bookworm's `libmount1`/`mount` 2.38.1-5+deb12u3 uses the legacy mount
system call. The June target-FD patch alone does not bind that call to the
checked inode. Ubuntu's older-release backport has the same limitation.
The repair therefore also carries the relevant September upstream legacy
target pinning and pre-canonicalization hardening, without importing the new
mount API, hooks, public ABI, or unrelated utilities.

Primary references:

- <https://security-tracker.debian.org/tracker/CVE-2026-53613>
- <https://github.com/util-linux/util-linux/commit/0b010025a0e429bc80355c94db86a843395d49e2>
- <https://github.com/util-linux/util-linux/commit/708d1b3c51932dc5ba8082c7368187715e6a8d78>
- <https://github.com/util-linux/util-linux/commit/2c773f336134acf016e639abb6f12ba7341fe4b8>
- <https://github.com/util-linux/util-linux/commit/c197f0f37a5ea5ca65a48c47f98135d5d3dd9ec0>

The adapted restricted path requires the deployed Linux kernel's `openat2`
and `/proc/self/fd`. It fails closed when those facilities are unavailable;
it does not use the older unsafe last-component-only fallback. Unrestricted
root contexts and helper invocation remain compatible. Helpers remain
responsible for their own mount implementations; no claim covers arbitrary
external helpers. Regression tests must exercise the real built library with
an intercepted mount call and synthetic inodes, without mounting a real
filesystem or acquiring privileges.

## ACL: caller migration, not a cosmetic library upgrade

Authenticated Debian ACL 2.4.0-1 was rebuilt for Bookworm as
`2.4.0-1~deb12u1+utilibre1`. All 44 old exports and dependencies are retained.
The new descriptor APIs and six deterministic old/new native CLI race cases
pass. The non-root upstream suite passes (10 pass, four root-only skips, two
expected NFS failures). Additional root tests have one test failure containing
two environmental assertions: Dash lacks `shopt`, and the container device
policy returns EPERM rather than ENXIO. Those limitations are preserved in
the private evidence, not converted to a clean-suite claim.

The legacy `acl_*_file` APIs intentionally retain pathname-following behavior.
Both installed GNU tar 1.34 and rsync 3.5.1 still reach those APIs during actual
ACL archive/copy operations, verified by a test-only function interception in
an isolated container. Regular ACL/content round trips with the new library
pass, but that is compatibility evidence, not proof that every caller is safe.
GNU tar's upstream 2.4.0 header-name fix alone is not a safe-API migration.
Consequently **CVE-2026-54369 remains open**; replacing libraries alone would
not satisfy the requested repair. No host service or library was changed.

CVE-2026-54370 concerns the separate `getfacl`, `setfacl`, and `chacl` utilities.
The CLI-only reviewer requires exact live-image/host evidence that the `acl`
package and those executable paths are absent. It never attributes the library
caller issue or a whole source package as not affected. The library remains
installed; no files are removed to change the scan result.

References inspected on 12 October 2026:

- <https://www.openwall.com/lists/oss-security/2026/06/29/1>
- <https://security-tracker.debian.org/tracker/CVE-2026-54369>
- <https://security-tracker.debian.org/tracker/CVE-2026-54370>

## Mount verification limits

Each Bookworm image passes six unprivileged inode/symlink regression cases.
All 17 targeted libmount upstream tests pass. The complete 225-test upstream
run retains one independently reproduced baseline `lsfd` device-encoding
failure; it is not reported as a clean full suite. Existing native application
fixtures cover all eight image roles. Initial wishlist hydration and CryptPad
network-change test failures remain recorded alongside clean reruns.

The immutable full-source offer is
`security-bookworm-mount-20261012-source.tar.gz`, SHA256
`4d25fc4768bcfd418ae87e3bc64cd3389e7137a79dda6535665f2a5abbaf7480`.
Root owns production pin changes, public source publication and ledger review.

## Ubuntu Noble release handoff

Only `mount` and `libmount1` are replaced, at
`2.39.3-9ubuntu6.6+utilibre1`, in Addy's database and Redlib. The authenticated
Ubuntu vendor `6.6` update supplies the first target-descriptor change; its
classic mount path still needs September's upstream descriptor/pre-canonical
completion. All 318 original exports, SONAME, dependency names, earlier native
repairs, unrelated package/application bytes and runtime configuration match
the exact live predecessor. No libc or application stack is upgraded.

The 261-test full suite has two `lsfd` device-encoding failures independently
reproduced with Ubuntu's official binary. All 17 targeted libmount tests and
12 old/new synthetic cases pass; six fixed cases also pass per candidate.
Addy's native authenticated transaction, least-privilege denial, TLS and
disconnected second-instance dump/restore pass. Redlib's native startup and
settings page pass; only its unchanged startup OAuth request reaches Reddit,
and no visitor search/media fetch is used as a load test.

Completed root-maintainer sequence (one image at a time):

```sh
node deployment/maintenance/mount-acl-final/ubuntu-source-offer.mjs --publish
node deployment/maintenance/mount-acl-final/ubuntu-release.mjs prepare addy
node deployment/maintenance/mount-acl-final/ubuntu-release.mjs apply addy
node deployment/maintenance/mount-acl-final/ubuntu-source-offer-v2.mjs --publish
node deployment/maintenance/mount-acl-final/ubuntu-release.mjs reprepare redlib
node deployment/maintenance/mount-acl-final/ubuntu-release.mjs apply redlib
```

The release helper gates the public source bytes, fresh exact native and
application receipts, unchanged service configuration, unchanged data volumes,
and exact predecessor/candidate IDs. A failed readiness check restores the
predecessor pin and recreates its unchanged service/namespace companions.
No data migration occurs. Root registers the two completed receipts in the
existing overlay ancestry registry before a fresh scan/review.

The immutable source offer is
`security-noble-mount-20261012-source.tar.gz`, SHA256
`9661403044f1420f0a2f4fbf48b9cfc3351152713232cfad0f403ff16cea3c84`.
Redlib's first guarded attempt stopped before changing its pin or recreating
the service: the image was selected by both a Compose default and an explicit
`REDLIB_IMAGE` assignment. The failed receipt is retained. The corrected
helper verifies and changes exactly those two matching image references,
rejects unexpected overrides, and reverses only that same pair on rollback.
It records hashes, never other environment contents. Re-preparation confirmed
the predecessor remained healthy and its resolved configuration was unchanged.

The corrected integration is published in the additive immutable
`security-noble-mount-20261012-source-v2.tar.gz`, SHA256
`de427630fb7d10627a133017f709eec13f8f930c5e28301aa812380cca683c70`.
The initial archive, native packages, original source and Addy release receipt
remain unchanged. The completed Redlib receipt binds the second offer.

After the fresh scan, `review.mjs` handles Bookworm, `ubuntu-review.mjs` handles
Noble, and `acl-cli-review.mjs` separately proposes only absent CLI-component
attribution. These programs write review proposals, never the live ledger.

The ACL collector checks live package/command state without relaxing dropped
capabilities. It separately examines each exact image read-only, without user
mounts. Host checks cover native executable roots. All 35 affected container
roles and the host passed the preliminary presence check; a fresh scan must
still match the exact artifact before any attribution is proposed.

## Python applications on Debian amd64

Use `check-python-consumers.py` for the December Family Chess, TRIP and
LiberaForms compatibility trials only. It accepts the reviewed ELF bytes
of libacl1 2.3.2-2+b1 and 2.4.0-1. For each original and trial image set
`image` to its immutable ID. Confirm the application UID against the
candidate receipt. Use a fresh disk-backed directory on an ACL-enabled
filesystem and no application data.

```bash
case "$image" in sha256:*) ;; *) exit 1 ;; esac
user=$(docker image inspect --format '{{.Config.User}}' "$image")
uid=${user%%:*}
case "$uid" in 1000|10001|4002) ;; *) exit 1 ;; esac
trial=$(mktemp -d "$work/permissions.XXXXXXXX")
chown "$uid:$uid" "$trial"
docker run --pull never --rm -i --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --cpus 1 --memory 384m --pids-limit 48 \
  --mount "type=bind,src=$trial,dst=/trial" --entrypoint python "$image" -IB - \
  <deployment/maintenance/mount-acl-final/check-python-consumers.py
rmdir "$trial"
```

The check compares ordinary file copy and archive restoration including
owner, mode, access ACLs, default ACLs and contents. Only the 2.4.0-1
case exercises the new provider through a direct descriptor copy. Record
all seven linked programs separately with `readelf -dW` and
`readelf --dyn-syms -W`. An exported API and a successful copy do not show
that callers have adopted new interfaces. Keep the two ACL reviews open.
