# BentoPDF browser signature review — isolated candidate

BentoPDF 2.8.11 already has a [browser validator](https://github.com/alam00000/bentopdf/blob/f638f8e4db66cb69dec35ca061ad89034dd62445/src/js/logic/validate-signature-pdf.ts).
Utilibre's [asset preparation](../prepare-bentopdf-airgap.mjs) deliberately
disables `validate-signature-pdf`. The [November release](../../../docs/records/bentopdf-updater-2026-11-11.md)
retains that restriction. This rehearsal does not modify the switch, the
release recipe, the portal, any public URL or a running service.

## Proposed path

Reuse BentoPDF's native browser tool with local trust anchors, pending
separate approval of the provider, dependency policy and service change.
No additional service or VM is needed for this rehearsal. Keep PDF signature
verification separate from signing, C2PA inspection and timestamp checks.

Before any activation:

1. Obtain a current review against the original reason the feature was
   disabled. A package version alone cannot resolve that decision.
2. Build the *full* candidate under the existing
   [BentoPDF release procedure](../../maintenance/releases-20261111/README.md#bentopdf-inputs-and-build)
   in isolation. Keep production settings and the published source offer
   intact. Review the asset, licensing and dependency changes with this
   candidate's exact hashes.
3. Exercise the real page, English and Spanish copy, mobile and desktop
   upload controls, changing and removing the trust anchor, expired
   certificates, unsupported algorithms, multiple signatures and PDF
   revisions. Verify that no documents, names or certificates leave the
   browser. Rehearse restoring the previous image and source bundle.
4. Require the UI to distinguish the integrity of the covered bytes,
   whether they cover the current file, certificate time validity and
   trust relative to a separately supplied public certificate. A person
   selecting a certificate does not establish a signer's identity. Avoid
   claims about revocation, accreditation and legal effect.

## Rehearse the engine

Use a disposable Linux host with the portal's locked Playwright and
TypeScript dependencies, Node 24, OpenSSL, curl, iproute2 and unshare.
Use a fresh input directory per run. Set the path to the Playwright
headless shell directory installed on that machine.

```bash
cd deployment/toolbox/signature-review
inputs=/var/tmp/codex/bentopdf-review-$(date -u +%Y%m%d)/inputs
export BENTO_HEADLESS_SHELL_DIR=/path/to/chrome-headless-shell-linux64
./review.sh --fetch "$inputs"
./review.sh --check "$inputs"
```

The explicit fetch retrieves the one pinned TypeScript file and the
node-forge 1.4.1 archive from raw.githubusercontent.com and registry.npmjs.org.
The check verifies the module digest, the dependency digest against
the [lock patch](../../maintenance/releases-20261111/bentopdf-dependencies.patch)
and the existing feature restriction. It requires root for private network
and mount namespaces. Compilation and the browser run unprivileged with
loopback only. The wrapper cleans up its own temporary keys and files.
Remove the input directory when the review is complete.

The browser uses the upstream validator's unchanged logic. The test
supplies only an identity translation function and the UMD export of
the locked node-forge package. A synthetic one-page PDF and a short-lived
self-signed certificate are generated for each run. No production key,
user document or external validation provider participates.

## Evidence on 16 December 2026

All five cases passed in Chromium 151.0.7922.34. The remote request guard
observed no external requests. The browser loaded only the test harness
and reviewed code over local HTTPS.

| Synthetic input | Required observation |
| --- | --- |
| Unsigned | Zero signatures |
| Signed with matching supplied certificate | Full coverage, verified and trusted against that certificate |
| Same file without an anchor | Signature intact, signer untrusted |
| Changed signed bytes | Verification fails |
| Bytes appended after signing | Original signed range intact, partial coverage of the current file |

This covers the browser engine under the test conditions only. The full
application, issuer identity, certificate revocation and public readiness
remain unverified. The production restriction remains in force.
