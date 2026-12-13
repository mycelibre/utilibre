# Critical/high maintenance — 26 November 2026

This directory contains the finite build, verification, release and review
recipes for this batch. Private evidence is under
`/var/lib/utilibre-maintenance/security-20261126/`. The initial scan, queue and
decisions are retained there as `before-security*.json`. Failed preparations
are retained separately. Repository manifests bind exact images and packages;
they are not generic permission to rebuild or update arbitrary services.

## Completed changes

- Four host OpenSSL packages use `3.5.9-1~deb13u1+utilibre2`. After the operator
  confirmed console and backup availability, the package update and scoped
  manager/service restarts passed. Fresh process maps contain no deleted
  predecessor SSL/crypto library consumers. No VM reboot is claimed.
- OpenSSL source builds cover ordinary Debian, the existing FIPS integration,
  and DHI. Each full upstream run passed 347 test files and 4,932 tests. The
  new QUIC fix is added to the authenticated source while retaining earlier
  fixes. The FIPS provider payload and configuration remain unchanged.
- Twenty-three runtime images, used by 29 containers, received those builds.
  Twenty of those images also received the signed Trixie Zstandard update.
  Distroless Yopass and the package-manager-free Penpot admin image use finite
  adapters. Neither gains a shell or package manager.
- 4get received signed Alpine libfontenc 1.1.10-r0. Its native PHP, Apache,
  image and font checks and frozen candidate scan passed.
- Seventeen HTTP origin listeners now accept the exact edge address only.
  See [the firewall runbook](../../../docs/firewall.md).
- Unused NFSd, ksmbd, netfs and XFS module loading is blocked. The explicit
  empty softdep entries are necessary on this kmod version. Core dumps are
  discarded and unprivileged user namespace creation is disabled. Native
  namespace probes and Penpot PDF export passed, without changing the
  application's existing browser flags or restarting production containers.

## Remaining work and review boundaries

The Bookworm Zstandard rebuild and all eight consumer releases are complete,
tracked in `zstd-bookworm-build/` and `runtime-bookworm/`. Including OpenSSL and
fontenc, 32 images used by 38 containers have passed their release gates.
The complete native package build passes. One upstream shell block used
an unset numeric option and skipped three compression-size comparisons; that
block was rerun verbatim with the ordinary option value against the final
packages. `supplemental-native.json` records the passing checks and is required
by the release gate. A test-helper permission failure was retained separately.
The corrected integration is in the immutable `source-v2` archive; the first
archive is preserved. Public downloads of all four current source offers
match their published SHA-256 values.

CVE-2026-54369 remains open. The vendor ACL candidate preserves ordinary
copy/archive ACLs, but existing pathname API callers still require a compatible
migration. Library replacement, capability restrictions and absence of an ACL
CLI do not establish that repair. The previous custom ACL repair/reproduction
route was rejected by automatic approval review for cybersecurity risk; this
batch uses read-only assessment and ordinary vendor compatibility evidence.
See [the earlier work](../mount-acl-final/README.md).

Raw scanner output is retained. `review-runtime.py` preserves only unexpired
reviews for unchanged packages with the same roles/configuration and advisory
snapshot, without extending their original expiry. Source-repair reviews check
the deployed ELF bytes against pinned packages. Special reviews cover DHI's
stale package labels and Grist's source-lock/runtime binding.

The kernel review distinguishes twelve not-affected records from eight
configuration mitigations. The operator supplied the physical CPU model
**EPYC 7502P**; AMD identifies it as EPYC 7002, outside AMD-SB-3055's affected
families. The generic VM CPU mask cannot independently attest the host model.
The PCI legacy handlers are absent on this x86 VM. Other exclusions require
the exact running kernel's architecture/configuration. Namespace mitigations
also require no XFRM policies, bounded fragment thresholds, no nosuid overlay
backing mounts and no SYS_ADMIN/NET_ADMIN in workload capability bounds.
These are not claims that the kernel source is fully patched.

An explicit booted-kernel inventory now maps Debian's signed package through
its `Built-Using` Linux source and checks the running build. It found nineteen
additional high matches in 6.12.117, fixed by the already installed 6.12.118.
The daily scanner includes this inventory; queue rebuilding fails closed when
the boot identity differs. Kernel source/boot evidence is separate from headers.
`kernel-reboot.py prepare` checks the new and rollback boot files, startup
services and preboot evidence. The one-shot service runs `verify` after the
authorized reboot, retaining progress and result receipts independently of this
Codex session. It never reboots on its own or retries a reboot. The
[postboot status](../../../docs/records/security-2026-11-26-postboot.md) must show
successful verification before activation is claimed. Thirty ACL records remain
open even after a successful kernel boot.

Reviews expire after seven days unless an earlier original expiry is retained.
Reassess after kernel, hardware, image, role or relevant policy changes. The
separate Proxmox host and Caddy VM are outside this VM's scanner coverage.

## Release and rollback

`approve-runtime.py` checks source publication, native application evidence,
complete image/package scope, ABI/TLS where applicable, and the frozen
all-severity scanner comparison. `release-ready.py` then uses the existing
scoped release guard. An application or scope failure holds the candidate;
it does not become a review exception. Test databases and documents are
fictional and isolated from production mounts and providers.

Per-image `rollback-utilibre-*.json` and `release-utilibre-*.json` bind the exact
predecessor, Compose pins and service groups. Retain those old images. Roll
back only the affected group using its recorded predecessor; do not restore
unrelated configuration or application data. Host rollback packages are in
`host-openssl/rollback/`; downgrading requires reactivating libraries in all
consumers and checking SSH/network/service health again.

The kernel changes are independent root-owned policy files:

- `/etc/modprobe.d/00-utilibre-unused-filesystems.conf`
- `/etc/sysctl.d/90-utilibre-no-core.conf`
- `/etc/sysctl.d/91-utilibre-user-namespaces.conf`

Before changing them, inspect the corresponding `before.json` and release
proof, restore only the recorded setting, and reopen the affected reviews.
Enabling unprivileged namespaces can be necessary for a future rootless
container or browser sandbox; it also removes this batch's kernel mitigation.
Do not unload filesystem or networking modules as a rollback action.
