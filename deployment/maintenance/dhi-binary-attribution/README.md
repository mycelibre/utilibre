# Exact DHI binary-subpackage attribution

Read-only review, 12 October 2026. This covers only five retained scanner
records for the existing Penpot exporter/frontend. It does not patch software,
edit DHI metadata, or clear an entire source package or application.

## What is proved

- Exporter `libperl5.40` and `perl-base`: scanner fragment `5.40.1-6+dhi7`;
  actual package `5.40.1-6+dhi+deb13u1+dhi2`.
- Frontend `perl-base`: scanner fragment `5.40.1-6+dhi3`; same actual package.
- Frontend `libsystemd0` and `libudev1`: scanner fragment
  `257.13-1~deb13u1+dhi1`; actual package `257.13-1~deb13u1+dhi2`.

Each stale version is checked in its real `/var/lib/dpkg/status.d/` fragment,
whose exact bytes are hashed without modification. Each complete current
package inventory, including every regular file and symbolic link, must match
its authenticated archive. Missing documentation is not silently disregarded.

The four archives total 6,595,444 bytes. Acquisition reuses the pinned DHI key,
clear-signed InRelease and compressed package index already retained by
`xserver-followup/authenticate-dhi.mjs`. Signature, index SHA256, exact package
stanza, archive SHA256, package name and actual version are all rechecked.
No new APT transaction, compiler, package installation or production write is
necessary. Package archives and detailed receipts stay outside Git.

The existing component policy identifies
[CVE-2026-9538](https://security-tracker.debian.org/tracker/CVE-2026-9538) in the
separate `Archive::Tar` module and
[CVE-2026-16742](https://security-tracker.debian.org/tracker/CVE-2026-16742) in
`systemd-homed`. Neither component is in these inspected binary subpackages.
**The affected sibling packages remain outside this review.** An installed
`perl-modules-5.40`, `perl`, or `systemd-homed` is never covered. This is not a
claim that a vulnerable component elsewhere in an image is harmless.

## Run and renew

```sh
node --test deployment/maintenance/dhi-binary-attribution/policy.test.mjs
node deployment/maintenance/dhi-binary-attribution/acquire.mjs
node deployment/maintenance/dhi-binary-attribution/review.mjs
```

The first completed inventory produced five drafts with zero skipped groups.
The three bounded policy tests reject other versions, images, CVEs, roles,
affected siblings, incomplete payload evidence and mismatched stale fragments.

Private output is under
`/var/lib/utilibre-maintenance/dhi-binary-attribution-20261012/`.
`review.json` contains unapplied, seven-day `not-affected` proposals;
`evidence.json` links complete package inventories and raw fragment hashes.
Only the parent-maintained explicit application gate may apply them.

`policy.mjs` exports `reviewFile`, `expectedStatus`, `eligible` and `prove`.
The scope is deliberately pinned to the five observed package/CVE/version/
role/image combinations. A changed image requires deliberate renewed review,
not an automatic inherited exclusion. A concurrent scan or deployment aborts
the check; a mismatched payload is reported as skipped and never waived.
The raw scanner findings and installed versions remain intact. No rollback is
needed because no application or production configuration was changed.

The exporter also has one explicitly supported successor: `415f223b…` after
the completed native one-screen Xvfb release from `906460df…`. This does not
inherit an image-wide exemption. Before reviewing its two stale Perl records,
the adapter verifies exact role, predecessor/successor, references, completed
release, source/native/application gates and live Xvfb/common-package bytes.
It then repeats the full signed Perl-package inventory and unchanged residual
fragment checks above. Both original records remain supported; unknown later
images, changed package files and affected sibling modules still fail closed.
Frontend scope and versions are unchanged.

On 22 November, the reviewer was extended to the exact current frontend and
exporter images. For these images it checks the complete role-specific release
lineage from the original image, then compares every installed regular file and
symlink of each affected binary package with its authenticated DHI archive. It
also verifies the stale scanner version in the unchanged status fragment and
the absence of Archive::Tar or systemd-homed from the specific package. This
package attribution is independent of later Xvfb changes. Five current records
passed; the raw scan and affected sibling packages remain unchanged. The new
negative test rejects altered lineage, package payload and unlisted images.

## Penpot frontend, 21 December 2026

The separate `frontend-20261221.json` lock ties eight exact archive hashes to
one running frontend and its stale dpkg fragments. Put the authenticated
archives in a private directory as `<binary-package-name>.deb`. Use a private
`TMPDIR` beneath `/var/tmp/codex`. From this directory run

```sh
python3 -IB frontend.py "$ARCHIVES" > "$TMPDIR/frontend-evidence.json"
python3 -m unittest -q
```

The helper checks the active dpkg entries and reuses the glibc archive
reader, which excludes documentation, manual pages and lintian files.
Every other file and link must match. Every nginx process must map the
exact libc, OpenSSL and PCRE library inodes on the measured device.
A changed process set or deleted mapping invalidates the run. The same
version label with a different archive hash is insufficient.

Review the output manually against the same scanned image, sole consumer
and exact obsolete package version. Check that the Debian version without
the vendor suffix reaches the listed fix using `dpkg --compare-versions`.
Keep records without a listed fix, unmatched packages and current-version
findings open. No metadata or ledger is edited by this helper.

### Checking duplicate Penpot version labels

For the December 22 review, use the same eight archives plus the seven
pins in `frontend-extra-20261222-inputs.json`. Set `ARCHIVES` to a
directory with one verified `<package>.deb` for each pin, `QUEUE` to the
completed scan's current queue and `TMPDIR` to private disk scratch.

```sh
python3 -IB frontend.py "$ARCHIVES" --version-pairs "$QUEUE" > "$TMPDIR/pairs.json"
python3 -m unittest -q
```

Pairing answers a different question from the fix comparison above.
Does a second, current record already track the very same advisory for
the installed package on this image? Each pair contains the obsolete
and current keys. The tool verifies both keys, the consumer, the fragment
and the archive payload. It reports no pair for a missing or unchecked
current record. It never writes a review decision.

Before classifying a duplicate, independently check the immutable image
against the same payload and rule out any second installed provider.
Keep the installed version's finding and its own review status intact.
A duplicate metadata finding provides no evidence that the advisory
itself was fixed. Leave unmatched labels open for separate investigation.
