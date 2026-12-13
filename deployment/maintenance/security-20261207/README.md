# Utilibre security and availability changes, 7 December 2026

## Debian kernel

The Utilibre VM still boots Debian `6.12.118-1`. The IPv6 fragment guard drops
incoming fragments on `eth0` before kernel reassembly. Ordinary outbound IPv6
and public HTTPS checks passed after activation. The guard affects legitimate
fragmented IPv6 traffic as well and is temporary. Keep the kernel finding open
until a patched kernel has booted and the security scan has verified it.
[Debian Security Tracker](https://security-tracker.debian.org/tracker/CVE-2026-139281)

`utilibre-ipv6-fragment-guard.service` owns its own nftables table. Stopping the
unit removes that table. Remove the guard after verifying a patched boot.

## Unfurl

Unfurl uses upstream `v2026.11.24` at `55093f643765c9b8ab773933a920f36b4249416d`.
Apply `deployment/unfurl/2026.11.24.patch` to that revision and copy the patched
`unfurl` directory and the SHA-256-verified vendor files into `source/unfurl`
in the Docker build context. `Dockerfile.20261207` uses the existing maintenance
image, `sha256:bb5386622b6c223c5fd0c7662f5cce3de844c96cc98e1b28e577e5ea76a8ec18`,
with the local tag `utilibre-unfurl-base:dec07-local`. The installed Python
dependencies and proxy policy carry forward. The patched parser preserves the
header-only mode and uses the upstream destination checks outside that mode.
The release passed the isolated redirect test and public Graph, Tree, Text,
and clipboard checks. [Published source](https://tools.utilibre.org/utilibre-source/unfurl-utilibre.tar.gz)

## Node runtime images

Chitchatter's tracker, Razzia's socket server, WBO, BiblioReads, and the LRCLIB
frontend run Node directly. Their replacement images remove the unused bundled
npm and npx tools, including npm's copy of `tar`. The Dockerfile takes the exact
prior runtime image and its existing runtime user. The deployment retained the
previous images for rollback and checked each public route after the scoped
recreation. The BiblioReads gateway initially returned 502 while the app was
starting. The verified deployment waited for public readiness before accepting
the replacement.

## Release monitoring

`utilibre-service-recovery.timer` polls MicroStudio and Utilibre Vector every
five minutes. It records public and origin results, including the MicroStudio
preview bundle and the WebAssembly referenced by the Vector editor. The latest
operator report lives in `/var/lib/utilibre-service-recovery/latest.json`.
The alert runner checks the live catalogue for gaps in offsite coverage.
The daily Chromium checks open MicroStudio's Projects panel and draw and export
a PNG in Utilibre Vector.

MicroStudio can receive one automatic start per incident after three consecutive
public and origin failures. The worker checks the exact stopped container, a
running matching gateway, exit status, the maintenance hold, and a fresh probe
before it attempts recovery. It verifies both paths after the start. Create
`/run/utilibre-service-recovery.hold` before planned work that deliberately
interrupts the editor. The local timer continues to record observations.
