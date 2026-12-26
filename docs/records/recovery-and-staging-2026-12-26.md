<!-- SPDX-FileCopyrightText: 2026 Mycelibre contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# Recovery and staging review, 26 December 2026

This record covers the application host at 3c614cbf and isolated work on
its successor. It does not assert release, external availability or recovery
of any production application. Keep [withdrawals](../account-withdrawal.md)
and the [admission pause](../../FOSS_POLICY.md) in effect.

## Backup safety

The transition preview still selected 17 of 25 sources. Eight of 27 classes
had insufficient evidence for expiry. Under the two job locks, a separate
read-only comparison found matching manifest checksums for 372 payloads
in 116 held generations. The 102 older verification notes do not grant
current receipts. Fourteen Vikunja ZIPs have a different file owner.
No original metadata was changed. The private inventory records the
generation, bytes, reason, fingerprint, responsible operator and next review.
Keep expiry suspended and escalate any unsuccessful scheduled producer.
A file check cannot establish application recovery.

Two synthetic controls passed on the parent. Fourteen synthetic omissions,
empty files and additions also passed selection when they should have
been held. [The regression](../../deployment/storagebox/membership.test.mjs)
now checks both selectors. It covers the installed community membership
and the two required Vikunja files. The community verifier checks its
members before restoring and requires an actual Rallly settings row.
The [expanded rehearsal](../../deployment/expanded/verify-sqlite.test.mjs)
covers missing Actual data, schema substitution, duplicate and redirected
members, corrupt bytes and the Wakapi owner check. Run it on Python with
SQLite serialization support. Preserve the withdrawn Wakapi data in place.

## Security scope

Fourteen candidate images were compared to the exact running parents with
the 25 December database. The comparison includes the five held candidates
for Actual, Reactive Resume, Rallly, Candlr and Bookplate. It found 99
fewer raw records, including 36 high records. Of 38 high records awaiting
review with a listed fix, 35 were absent in these candidates. These are
different counts because some raw matches already have dispositions.
No additional advisory and package pairs were observed. Recheck the
database age, artifact IDs and open decisions before every release.

Nine new candidates use domutils 4.1.2 with the reviewed
[compatibility adapter](../../deployment/toolbox/markmap/domutils-compat.mjs).
The dependency set uses dom-serializer 3.2.0, domhandler 6.0.1,
domelementtype 3.0.0 and entities 9.0.0. Verify registry signatures and
integrity against the reviewed workspace pins. Keep the existing selector
API where required. The Gathio candidate also includes Axios 1.21.1.
The two Newsletters images, RSSHub, BiblioReads, DeGoog, Wishlist and
Penpot exporter passed package resolution and consumer tests in the
offline image build. Recheck application behavior, lock and bundle
correspondence, export and rollback individually. The private build
contexts, image identities and comparisons are staging evidence only.
Publish reviewed source and retain earlier offers before promotion.

The ninth image builds on the Kuma driver candidate. Its isolated rehearsal
created HTTP and port monitors, restored an independent SQLite backup,
upgraded, rolled back and reapplied the candidate. A local webhook received
a synthetic test and returned an error, then accepted a second explicit
test during every phase. This does not demonstrate real notification
delivery or automatic retry. Four raw critical matches remain on that
candidate. Do not copy production dispositions. Keep the existing
[runtime checks](../security-priorities.md) and review every open decision.

The three other high records with fixes concern Undertow in the Penpot
backend. The present JAR bundles its classes. Verification of the 2.4.3.Final
and 2.4.4.Final publisher signatures stopped at the key certification
policy. Neither replacement was installed or executed. Require independently
accepted provenance, a complete application build and native compatibility
tests before considering a release.

## Portal and Select

Enlarged desktop text could overflow the homepage. The catalog now follows
the available width in document-relative units. The new browser case
runs the real local rendering server with synthetic configuration. It checks
keyboard search, focus, network boundaries, cookies, browser storage and
reflow at 200% root text size down to 320 CSS pixels in both languages.
Keep the [Select preview](../select-rubric.md) unpublished in search.
The exercise cannot establish production intermediary behavior, retention,
assistive technology usability or performance on an older physical phone.

## Reproduction and activation

Use a private disk-backed TMPDIR and the isolated environment from the
[25 December handoff](recheck-2026-12-25.md). Use a separate local Docker
daemon for the synthetic Kuma exercise. Verify the base and candidate
identities first. The driver rehearsal uses the recorded parent by ID.

```sh
node --test --test-concurrency=2 deployment/storagebox/*.test.mjs deployment/expanded/*.test.mjs deployment/community/tests/dispatcher.test.mjs deployment/utilibre/tests/backup-policy.test.mjs deployment/maintenance/{kuma-runtime.test.mjs,kuma-driver/prepare.test.mjs}
node deployment/maintenance/kuma-driver/rehearse.mjs "$candidate_image_id"
npm run check
cd portal
npm ci --ignore-scripts --no-audit --no-fund
npm run lint
npm run typecheck
npm run test:coverage
node_modules/.bin/playwright test --workers 2
```

1. Require the exact CI revision, a quiet job window, the correct locks,
   safe capacity and [effective backup units](../../deployment/storagebox/RETENTION.md).
   Stop on drift. Preserve prior source, jobs, portal pin and assets.
2. Resume previously active schedules after the update. Keep local rotation
   off. Review the next scheduled producers, new verified replacements,
   upload, matching attempt and recovery independently. Resolve each hold
   under the existing policy. Keep the older October configuration review
   separate. Never run expiry to test a change.
3. For a portal release verify the asset manifest, source revision,
   active probe IDs, withdrawal paths, health, local routes and scan.
   Roll back just the portal to the verified previous pin on a mismatch.
   If a producer fails retain its inputs, stop promotion and fix the
   producer while keeping the stricter validation intact.
4. For each data service require a new release review with corresponding
   source, a verified backup and isolated restore, identity and user
   task checks, rollback with compatible state, and a fresh exact scan.
   Stop on missing evidence. Require separate authority for production
   account, remote recovery and public edge checks.
