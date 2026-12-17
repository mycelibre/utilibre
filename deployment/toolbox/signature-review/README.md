# BentoPDF browser signature review

BentoPDF 2.8.11 has a [native validator](https://github.com/alam00000/bentopdf/blob/f638f8e4db66cb69dec35ca061ad89034dd62445/src/js/logic/validate-signature-pdf.ts).
Utilibre's [asset preparation](../prepare-bentopdf-airgap.mjs) deliberately
disables `validate-signature-pdf`. The [November release](../../../docs/records/bentopdf-updater-2026-11-11.md)
retains that restriction. This rehearsal runs the actual page on loopback.
It does not change the service, release scripts, public routes or source offer.

## Alpine trial 2.8.11-p2

The [advisory referenced in the original review](https://github.com/advisories/GHSA-86w9-cpqp-85rv)
was withdrawn as a duplicate. The [canonical record](https://github.com/advisories/GHSA-2g46-22mc-6gwp)
identifies version 1.4.1 as the corrected version for that particular issue.
The [upstream changelog](https://github.com/digitalbazaar/forge/blob/v1.4.5/CHANGELOG.md)
includes additional certificate-related corrections through 1.4.5. This
trial applies a [lockfile delta](forge-1.4.5.patch) from npm and
[English and Spanish explanations](trust-copy.patch) on top of the approved
November source inputs. It keeps the original signature engine, all PDF
workers, the toolbox offline policy and the November production switches.
Only the separately built trial has the native page available. The trial's
browser reads its actual configuration with no mocked feature setting.

Use a disposable amd64 Linux worker with the requirements under *Rehearse
the full candidate* below. Set BENTO_HEADLESS_SHELL_DIR as shown there.
Use the exact upstream Git clone or the provided source.tar archive. The
optional source archive for Hyper Compress is [pinned to its 1.0.3
commit](https://github.com/alam00000/bentopdf-hyper-compress/tree/148f20f3f4cd11035fdd53dd1c20fb5a5d21cf3b).
It is required for the source offer.

```bash
cd deployment/toolbox/signature-review
src=/path/to/source.tar
hyper=/path/to/hyper-source.tar.gz
work=/var/tmp/codex/bento-trial-$(date -u +%Y%m%d)
export BENTO_HEADLESS_SHELL_DIR=/path/to/chrome-headless-shell-linux64
./collect-candidate.sh --trial-fetch "$src" "$work" &&
./run-candidate.sh "$work" trial-stage &&
./run-alpine.sh "$work" trial-install
```

The trial acquisition also uses the public mirror.gcr.io Node repository.
The collector verifies the OCI index, linux/amd64 manifest and all four
individual layers, then extracts this exact builder without starting a
container. For a cached run replace the acquisition line with
`./collect-candidate.sh --trial-cached "$src" "$work" "$prior"`.
The two independent checkouts get Node 24.21.0 and npm 11.19.0 from the
verified Alpine image. The lock has SHA-256
`af2cd0cd7120feaac6abedcef8e9e7a33917668cb867eb8457f8b6eb299b13c2`.
There is no dependency resolution during either build.

Reserve the heavy build slot before each build. The example uses the
operator's existing lock. On another worker use its equivalent lock file.
The wrapper requires at least 15 GiB available before either compilation.
VitePress reads many translations concurrently, so its worker has an
8,192-file descriptor limit. Run the steps in order, stopping on failure.

```bash
lock=/var/lib/utilibre-maintenance/large-build.lock
free -g
flock -n "$lock" ./run-alpine.sh "$work" trial-build &&
flock -n "$lock" ./run-alpine.sh "$work" trial-docs &&
./run-candidate.sh "$work" trial-airgap &&
./run-candidate.sh "$work" trial-browser &&
./run-candidate.sh "$work" trial-workflows &&
./stage-source.sh "$work" "$hyper"
```

The packaged files remain under `$work/work/trial-site`. The real-page
checks use synthetic documents and verify the localized trust wording.
The workflow check reuses the pinned merge, compression, Markdown and
English/Spanish OCR tests. A throwaway copy of the checker maps its normal
hostname to a loopback HTTPS fixture server on a random port. Its receipt
identifies the static tree by content and explicitly distinguishes this
mode from an image or production result. Verify the digest from the web
root with the following command.

```bash
(cd "$work/work/trial-site" && LC_ALL=C find . -type f -printf '%P\0' |
  LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum)
```

The source stage writes the proposed shared index, license, and versioned
archive under `$work/work/offer`. It copies the clean source, matching
Hyper Compress source, changed files, patches, scripts, manifests,
licenses and synthetic workflow inputs. Nothing is published. Preserve
the prior source and index for rollback. Review the shared index against
the actual deployment before any separately approved publication.

## Earlier restricted rehearsal on 16 December 2026

[Recorded inputs and output hashes](evidence-2026-12-16.json) cover the
application build, 16 passing upstream extraction and trust tests, five verified
air-gap assets, and 44 passing Chromium checks. The browser ran each of the
following 11 cases in English and Spanish on desktop and emulated mobile.
All four page loads used the toolbox's [offline policy](../security-offline.conf).
No external requests or requests during document handling were observed.

| Synthetic input or action | Required observation |
| --- | --- |
| Unsigned PDF | No signatures |
| Freshly signed file | Full coverage, self-signed identity unverified |
| Supply the matching PEM certificate | Full coverage, trusted against that certificate |
| Replace it with another certificate | Signer outside the supplied chain |
| Provide the matching DER certificate | Trusted against that certificate |
| Remove the anchor | Trust disappears |
| Change signed bytes | Cryptographic verification fails |
| Append bytes | Signed part intact, partial coverage |
| Sign with an expired certificate | Certificate expired |
| Use SHA3-256 in CMS | Algorithm explicitly unsupported |
| Add a second signature via a PDF incremental update | First signature covers the earlier revision, second covers the full file |

The shared fixture generator uses disposable OpenSSL identities and generated
PDFs. Each browser context loads static assets over local HTTPS, waits for
network idle and goes offline before the file chooser receives a document.
The fixture server answers only local GET requests. Its only settings override
is an in-memory response to the native runtime configuration request. The
packaged configuration stays restricted and the browser mounts it read-only.
The browser test checks the displayed results, including the order of the
two signature cards. The separate five-case module test checks the underlying
verification flags.

## Rehearse the full candidate

Use a disposable, uncredentialed Linux worker with privileged namespace setup,
a local clone containing commit `f638f8e4db66cb69dec35ca061ad89034dd62445`,
Git, curl, iproute2, util-linux, bubblewrap, Node 24.22.3, npm 12.2.3,
OpenSSL 3.5, the portal's locked dependencies and the matching Playwright
Chromium headless shell. Use a fresh directory under `/var/tmp/codex`.
Reserve at least 8 GiB of disk space **after** preparing dependencies. Allow
only one heavy build, check `free -g` first and keep at least 8 GiB available.
The build wrapper requires 13 GiB available to start and uses two CPUs.
Set `BENTO_CPUS` to an allowed pair if CPUs 0 and 1 are unavailable.

The following commands require root on the isolated worker. Set both local
paths before running them. The explicit acquisition step downloads the locked
SheetJS archive, npm packages from registry.npmjs.org and the five assets in
the [runtime lock](../bentopdf-runtime-lock.json), including fonts from
raw.githubusercontent.com. Limit worker egress to these destinations. It
installs the lock with package scripts disabled to populate a private cache.
It does not run the application or its tests.

```bash
cd deployment/toolbox/signature-review
export BENTO_HEADLESS_SHELL_DIR=/path/to/chrome-headless-shell-linux64
src=/path/to/clean/bentopdf-clone
work=/var/tmp/codex/bento-review-$(date -u +%Y%m%d)
./collect-candidate.sh --fetch "$src" "$work"
```

For offline acquisition from a preserved prior work directory, replace the
last line with `./collect-candidate.sh --cached "$src" "$work" "$prior"`.
This copies the npm cache and the six directly downloaded files. The source
and integration scripts are checked again. A missing cached dependency stops
offline installation.

Run each step only after the previous one succeeds. Install, build and asset
preparation require fresh outputs. The browser step can be repeated.

```bash
./run-candidate.sh "$work" install &&
./run-candidate.sh "$work" build &&
./run-candidate.sh "$work" airgap &&
./run-candidate.sh "$work" browser
```

All four phases have loopback only. They run as an unprivileged user in
private mount and network namespaces without a container-management socket,
credentials or production directories. The scripts reject unexpected hashes
and changed adapter text. The implementation uses the following controls.

- The source is a checksum-pinned Git archive. The scripts derive the
  detached HEAD marker from its embedded commit ID. As no repository
  history is mounted, the upstream sitemap generator reports Git lookup
  errors and uses its filesystem date fallback. This rehearsal does not
  establish reproducible build bytes.
- The [reviewed patch](../../maintenance/releases-20261111/bentopdf-dependencies.patch)
  is checked and applied before installation. npm 12 uses a local copy of
  the exact SHA-512-verified SheetJS tarball. The adapter restores both
  original patched manifests and checks the dependency lock before tests.
- A temporary copy of the build adapter includes the native signature page.
  The cryptographic implementation stays unchanged. A temporary copy of
  asset preparation reads verified local downloads and retains the production
  runtime restriction. The browser step alone requests the candidate setting.
- Collect the last JSON line of the browser step and the upstream test summary.
  Discard the disposable work directory when finished. Do not copy its site
  tree, npm cache or test keys to a live deployment.

## Rehearse the engine alone

The smaller harness uses the same browser and TypeScript dependencies,
generated test identities and a local HTTPS origin. It checks unsigned,
trusted, untrusted, changed and appended inputs independently of UI text.
The explicit fetch retrieves the pinned TypeScript module and node-forge
1.4.1 archive from raw.githubusercontent.com and registry.npmjs.org. The
check verifies both inputs and the existing feature restriction, then uses
a loopback-only browser with an identity translation function.

```bash
cd deployment/toolbox/signature-review
inputs=/var/tmp/codex/bentopdf-review-$(date -u +%Y%m%d)/inputs
export BENTO_HEADLESS_SHELL_DIR=/path/to/chrome-headless-shell-linux64
./review.sh --fetch "$inputs"
./review.sh --check "$inputs"
```

## Remaining release decisions

The [service policy](../../../docs/service-pack.md) and production asset preparation
record a dependency-related restriction. A designated reviewer must resolve
that restriction against the exact candidate inputs before activation.
The tests above do not establish that the dependency review has passed.

Review both languages for clear distinctions between signature integrity,
coverage, certificate dates and trust relative to a supplied certificate.
A matching self-provided anchor cannot establish identity or revocation status.
No legal, accreditation or public trust claim is made. Physical mobile devices
and other browser engines remain untested.

Production would require a separately approved [release rehearsal](../../maintenance/releases-20261111/README.md#bentopdf-inputs-and-build)
with the pinned release builder, matching application and documentation
outputs, current source offer, full existing workflows, rollback rehearsal
and explicit service authorization.

The earlier restricted rehearsal used Debian and Node 24.22.3. That run
did not build, push or start a container image.

The [16 December trial](trial-2026-12-16.md#image-and-rollback-rehearsal)
used the November Alpine builder with Node 24.21.0. We built a local
candidate image. For the [rollback test](trial-evidence-2026-12-16.json),
we ran the previous image, the candidate and then the previous image
again, each with networking disabled. We did not publish the candidate
or activate it in production.
