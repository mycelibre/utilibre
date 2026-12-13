# Utilibre VM security maintenance, 4 December 2026

The release receipts and rollback artifacts are in
`/var/lib/utilibre-maintenance/security-20261204-K6KC2X/`. The current scanner
evidence and review queue are in `/var/lib/utilibre-maintenance/security.json`
and `/var/lib/utilibre-maintenance/security-queue.json`.

The 13:21 UTC rescan checked 112 images used by 179 running containers,
121 source and runtime targets, and the VM's installed packages. The live
container image identities and booted kernel matched the completed scan.

| Package and target records | Critical | High |
| --- | ---: | ---: |
| Raw scanner records | 117 | 4,840 |
| Awaiting review | 6 | 1,858 |

Five of the six open critical records are in retained build inputs. The
remaining critical record is in the running kernel. Exact reviews for
verified vendor packages, backports and mitigations expire after seven days.

## Deployed changes

- The portal, the 42 shared NGINX containers and nine browser tools use the
  signed Alpine OpenSSL 3.5.10-r0 and BusyBox 1.37.0-r32 packages. Offline scans
  compared each exact previous image and successor against the same advisory
  database. The shared NGINX and browser-tool overlays preserved account files,
  runtime configuration, mounts and application bytes. Tests covered NGINX
  HTTP and TLS, all gateway configuration files, browser-tool HTTP content and
  the LiveCodes desktop and mobile editor and preview workflows.
- Galene uses Pion DTLS 3.1.15. The live binary came from upstream Galene
  `6d9338e909fdecdd906150e4dda34e10d9869654` with the reviewed November Go
  module locks and [the December lock patch](galene-dtls.patch). The application
  checkout at `/opt/utilibre/src/galene` uses the updated locks. The isolated
  release test exercised two-client audio and video, screen sharing and
  reconnection. The public source archive contains the updated locks and
  matches the live binary's build record.
  [Corresponding source](https://tools.utilibre.org/utilibre-source/galene-utilibre.tar.gz?revision=20261204-dtls)
- The VM uses signed Debian OpenSSL `3.5.10-1~deb13u1` for `openssl`,
  `libssl3t64`, `libssl-dev` and `openssl-provider-legacy`. The operator
  confirmed a recovery console and backup before the scoped host service
  restart. SSH and networking passed, and the post-release check found zero
  consumers of the old libraries. Container identities and the boot ID
  matched the pre-release inventory.
  [Debian OpenSSL security advisory](https://security-tracker.debian.org/tracker/DSA-6682-1)

## Rollback

Each Compose release receipt identifies the previous image and the exact
configuration restore. The portal predecessor is
`utilibre-portal:livecodes-public-20261202-r2`, the shared NGINX predecessor is
`utilibre-maintenance-shared-nginx:20261128`, and the browser-tool predecessor
tags use `20261128`. The Galene receipt retains the prior Compose file,
previous binary, source locks and public source archive. Wait for an idle
Galene instance before recreating it.

The host preflight receipt records the four previous package paths and hashes.
A host rollback requires a recovery window and reactivation of library
consumers. The recovery receipts name the services and the checks for SSH,
network addresses and mapped library files.

The booted Debian stable kernel remains affected by CVE-2026-139281. The signed
Trixie and Trixie backports kernels available during this maintenance window
preceded the fix. The Debian ACL issue CVE-2026-54369 remains open on the
installed stable packages.
[Debian kernel advisory](https://security-tracker.debian.org/tracker/CVE-2026-139281)
[Debian ACL advisory](https://security-tracker.debian.org/tracker/CVE-2026-54369)
