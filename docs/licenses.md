# Licensing and source inventory

Review date: 2026-10-08

This is the operational license inventory for Utilibre after the access-gap
strategic reset. It is based on the npm lockfile, immutable Compose image/build
references, package license files, and official upstream repositories. It is
not legal advice.

## Utilibre integration code

Copyright © 2026 Mycelibre contributors.

Original portal, server, integration, configuration, scripts, tests, and
documentation in this repository are licensed under **AGPL-3.0-or-later**.
The complete text is in [`LICENSE`](../LICENSE). This grant does not relicense
separate upstream applications or their dependency closures.

The Utilibre identity assets under `portal/public/brand/` are excluded from
that grant. Their inclusion does not grant rights to use the Utilibre name,
logos, or marks outside this project. See
[`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).

The original core application changes include integration or hardening work:

- `config/searxng/sitecustomize.py` is a source-visible runtime logging hook
  that reduces accidental query disclosure; and
- `config/redlib/` contains a tracked redirect-hardening patch and reproducible
  build context.

Because modified SearXNG and Redlib behavior is offered over a network, the
public source offer must include the exact upstream revisions, local changes,
and build/deployment material.

FreshRSS, PrivateBin and internal RSSHub use pinned upstream images. Other
application projects include the small persistent patches recorded in
[the source-patch inventory](source-patches.md); do not treat the whole deployment
as unmodified. RSSHub remains internal FreshRSS support without its former
public-origin patch.

The current catalog ledger uses precise SPDX identifiers where the pinned
project grant supports them. An explicit human description replaces deprecated
bare GNU identifiers when the later-version scope is not established; that
description is not an SPDX identifier. The evidence and remaining questions are
in [the October license review](license-review.md). No unknown or proprietary
license is admitted by this distinction.

The 9 October follow-up checked current author repositories against installed
pins. The catalog now links the installed SearXNG grant, immutable FreshRSS and
Mini QR revisions, Donetick's separate frontend licence and the contradictory
package metadata for four catalog applications. Addy is confirmed
`AGPL-3.0-or-later`. Formal package declarations also support normalizing
AutoRedact to `GPL-3.0-only`, and FreshRSS, La Suite Projects and internal RSSHub
to `AGPL-3.0-only`. Deprecated SPDX identifiers remain valid; these changes use
their current spelling without editing upstream grants or component notices.
The review names the remaining generic or conflicting grants separately.

## LiveCodes

The [reviewed LiveCodes and sandbox revisions](../deployment/livecodes/README.md)
use the MIT license. The origin supplies upstream and browser dependency notices
under `/licenses/`. Utilibre's hosting integration is covered by this
repository's AGPL-3.0-or-later grant.

## Root Compose inventory

| Component | Reviewed version | License | Official source | Local status |
| --- | --- | --- | --- | --- |
| SearXNG | `2026.10.7-6671d89be` | AGPL-3.0-or-later | <https://github.com/searxng/searxng/tree/6671d89bede8c9fc108b17bb98916170f5657650> | Official image with disclosed local logging hook |
| Valkey | `9.1.1` | BSD-3-Clause | <https://github.com/valkey-io/valkey/tree/9.1.1> | Internal, unmodified, persistence disabled |
| Anubis | `1.27.0` | MIT | <https://github.com/TecharoHQ/anubis/tree/d39e26cedcc96bea5e4915297c756e7eec74aaf7> | Unmodified gate in front of Redlib |
| Redlib | commit `a4d36e954cf1bd64f209cd8868c5a29edc81b374` | AGPL-3.0-only | <https://github.com/redlib-org/redlib/tree/a4d36e954cf1bd64f209cd8868c5a29edc81b374> | Source-built with disclosed redirect hardening |
| Node.js portal runtime | `24.14.0` on Alpine 3.23 | Node.js MIT; Alpine packages retain their licenses | <https://github.com/nodejs/node/tree/v24.14.0> | Official base with Utilibre application layer |

## Additional application inventory

The authoritative digest and source list is
[`deployment/utilibre/SOURCE_MANIFEST.md`](../deployment/utilibre/SOURCE_MANIFEST.md).

| Component | Reviewed version | License | Official source | Role |
| --- | --- | --- | --- | --- |
| FreshRSS | `1.29.1` | AGPL-3.0-only | <https://github.com/FreshRSS/FreshRSS/tree/1.29.1> | Operated persistent feed reader |
| RSSHub | commit `40aca9548e99eefd519ff7abbb937560fc037c95` | AGPL-3.0-only | <https://github.com/DIYgod/RSSHub/tree/40aca9548e99eefd519ff7abbb937560fc037c95> | Internal FreshRSS support; no public route |
| PrivateBin | `2.0.6` | Zlib | <https://github.com/PrivateBin/PrivateBin/tree/2.0.6> | Operated encrypted-paste service |
| PostgreSQL | `17.11` | PostgreSQL License | <https://github.com/postgres/postgres/tree/REL_17_11> | Internal FreshRSS database |
| Valkey | `9.1.1` | BSD-3-Clause | <https://github.com/valkey-io/valkey/tree/9.1.1> | Internal ephemeral RSSHub cache |

## Portal browser and npm dependencies

The portal bundles no third-party end-user tool library. Two npm packages
contribute self-hosted font assets to the production build:

| Package / font | Version | License | Source |
| --- | --- | --- | --- |
| `@fontsource-variable/newsreader` | `5.3.0` | OFL-1.1 | <https://github.com/fontsource/font-files/tree/main/fonts/variable/newsreader> |
| `@fontsource-variable/atkinson-hyperlegible-next` | `5.3.0` | OFL-1.1 | <https://github.com/fontsource/font-files/tree/main/fonts/variable/atkinson-hyperlegible-next> |

Direct build/test dependencies include Vite (MIT), TypeScript (Apache-2.0),
ESLint (MIT), typescript-eslint (MIT), Vitest (MIT), Playwright (Apache-2.0),
and `@types/node` (MIT). Exact versions, transitive packages, integrity hashes,
and optional platform packages are authoritative in
`portal/package-lock.json`.

## Source-offer and attribution practice

1. `SOURCE_CODE_URL` identifies the exact public source corresponding to the
   deployed portal and integration revision.
2. Preserve upstream copyright, license, and NOTICE files when redistributing
   packages or images.
3. For a modified AGPL service, publish exact upstream source, local changes,
   lockfiles, and build/install scripts at no charge to network users.
4. Record every deployed tag/commit, image digest, license, purpose, data flow,
   and modification state before public activation.
5. Keep project names factual and never imply affiliation or authorship.
6. Move a removed component out of the active inventory without erasing the
   notices needed for any archived copy still distributed.
7. Re-run the catalog policy gate and update this inventory whenever a service
   or dependency changes.

An npm license field, repository URL, or FOSS license alone is not sufficient
admission evidence. Review the actual license text, source revision, compiled
artifact, access gap, maintenance, security, privacy, resource use, and
self-hosting path.
