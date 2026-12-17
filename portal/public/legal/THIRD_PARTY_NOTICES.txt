# Third-party notices

This file records third-party software used by or referenced from this
repository. The inventory was checked against `portal/package-lock.json`, the
pinned container references in `compose.yaml`, and the upstream sources on
2026-09-03.

Utilibre hosts independently maintained FOSS applications. Its original code
is limited to catalog, localization, routing, configuration, disclosure,
security hardening, and other integration glue; it is not the implementation
of a cataloged end-user tool. That glue is licensed under AGPL-3.0-or-later;
see `LICENSE`. The development-assistance disclosure and project role are
recorded in [`TRANSPARENCY.md`](TRANSPARENCY.md). Each component below remains
under its own license. Nothing here grants rights to an upstream name, logo,
or trademark.

The separately managed `deployment/utilibre` Compose stack has its own exact
application, image, source-revision, license, and modification inventory in
[`deployment/utilibre/SOURCE_MANIFEST.md`](deployment/utilibre/SOURCE_MANIFEST.md).
That manifest covers FreshRSS, internal RSSHub, PrivateBin, PostgreSQL, and
Valkey. Those applications are not bundled into the portal browser assets.

## LiveCodes (December 2)

LiveCodes v49 at `69260cf27c9b34fdfafb29499c7324a5b404d145` and the
separate LiveCodes v9 sandbox at `32c34b559bf33b342c83292978a49f9841542c10`
are MIT-licensed. Utilibre's integration adds bilingual file controls and
configures the local sandbox and assets. The public routes were verified on
2 December 2026. Pins, license evidence, and the preparation procedure are recorded in [the deployment review](deployment/livecodes/README.md).
The editor serves the original notices for its separately pinned browser
dependencies at `/licenses/`.

## TeXlyre (October 11)

TeXlyre 0.13.0-p1, revision `0b5ebfd3dbcd2d3647dc777e8de9cbe0692b7950`,
and its BusyTeX 1.4.0 wrapper are AGPL-3.0-or-later. The full native editor and
browser compiler are retained. Utilibre configures local-only operation, pins
security dependency updates, corrects instance privacy/source text and removes
unsupported engine choices. Source, notices and build material are served at
`https://latex.utilibre.org/utilibre-source/texlyre-utilibre.tar.gz`.
Compiler, fonts, packages and other dependencies retain their individual
licenses and upstream build/source references; see
[`docs/records/texlyre-2026-10-11.md`](docs/records/texlyre-2026-10-11.md).

## LibreSpeed (October 11)

LibreSpeed Go 1.1.6, revision `7bbfadeeed710500752496f952bbcfb66ab3bdb9`,
is LGPL-3.0-or-later; see [upstream](https://github.com/librespeed/speedtest-go/tree/v1.1.6).
The full upstream measurement worker and backend are preserved. The local p1
build updates pinned Go dependencies and adapts the supplied example UI for
English/Spanish, accessibility, local assets and native test settings. Complete
source, upstream license and build recipes are served at
`https://pdf.utilibre.org/utilibre-source/librespeed-utilibre.tar.gz`.
Dependencies retain their own licenses. Review and deployment limits:
[`docs/records/librespeed-latex-chat-2026-10-11.md`](docs/records/librespeed-latex-chat-2026-10-11.md).

## Browser tool additions on October 7

Excalidraw (MIT), SVGEdit (MIT application), CyberChef (Apache-2.0) and Image
Scrubber (MIT root license) are separately hosted static applications. SVGEdit
also contains Apache-2.0, ISC, LGPL-3.0-or-later and X11 components recorded in
its preserved `licenseInfo.json`. The manifest and public source archives below
include their exact revisions, notices, local security/configuration changes
and build recipes. Application dependencies retain their own notices.

ZIP Manager (MIT), RAWGraphs (Apache-2.0), AudioMass (MIT application) and
miniPaint (MIT) retain their upstream notices. Exact revisions and license
filenames are in `deployment/toolbox/browser-manifest.json`; public source
archives include the integration recipes. AudioMass has separate BSD/LGPL
dependency notices in its supplied `THIRD_PARTY_NOTICES.md`.

OmniTools remains an MIT application, but its IMG.LY background-removal 1.7.0
component uses **GNU AGPLv3 (version scope unconfirmed)**; it does not inherit
OmniTools’ MIT licence. See `docs/license-review.md` for the exact scope review. Its ISNET model and ONNX runtime are identified
as MIT in upstream `ThirdPartyLicenses.json`. We mirror the versioned model
assets with SHA-256 verification and publish the component source/package and
notices alongside the OmniTools source and integration archive. Source:
<https://github.com/imgly/background-removal-js/tree/12f56cc4f2a90d624e165a715748d22efc7a1d93>.

## Optional transfer relay and collaborative whiteboard (October 7)

Coturn 4.7.0 (BSD-3-Clause; <https://github.com/coturn/coturn/tree/4.7.0>) is
prepared as a separately disabled, bounded TURN option; no new portal dependency.
Its official image digest and packaging recipe are in `deployment/community/turn`.

WBO / Whitebophir 2.9.0, revision
`f37875a6b427397e579e2a869caf073ae87ee264`, is AGPL-3.0-or-later
(<https://github.com/lovasoa/whitebophir/tree/f37875a6b427397e579e2a869caf073ae87ee264>).
The separate application retains upstream notices. Our deployment pins patched
dependencies and uses its native head-template hook and landing-page template
for bilingual privacy information, not a forked collaboration protocol.
`deployment/community/publish-wbo-source.sh` publishes the exact source,
dependency lockfile, integration and build recipe at the application's
`/utilibre-source/wbo-utilibre.tar.gz`. Deployment limits and checks are recorded
in `docs/next-features.md`. Excalidraw remains a separate, unchanged local editor.

## Project identity assets

Copyright © 2026 Mycelibre contributors applies to this repository's original
software and documentation.

The Utilibre logo kit under `portal/public/brand/` was supplied by the user for
this project. The files were copied unchanged from the supplied kit. Its
included README identifies the official coral as `#D85A30`, the neutral dark
as `#2C2C2A`, and says the horizontal wordmark was converted to vector
outlines. These identity assets are explicitly excluded from the
AGPL-3.0-or-later grant covering this repository's original software and
documentation. All rights in the identity assets remain reserved by their
respective owner or owners; their presence here does not grant a trademark
license or rights to use the Utilibre identity outside this project.

## Server-side public-page rendering (2026-10-07)

LinkeDOM 0.18.13 (ISC; <https://github.com/WebReflection/linkedom>) serializes
the portal's own public components on the server. It does not run visitor code,
fetch assets, add tracking, or appear in browser bundles. The production build
includes the exact bundled transitive-package licenses in
`server-built/THIRD_PARTY_NOTICES.txt`, also served at
`/legal/server-renderer-notices.txt`. The lockfile pins the dependency tree.

## Self-hosted font assets

The following exact npm packages are build-time dependencies. When imported
by the portal stylesheet or entry module, Vite copies their CSS and WOFF2 font
files into the production build so browsers load them from the Utilibre origin;
no runtime font CDN is required.

| Package / font | Version | License | Source |
| --- | --- | --- | --- |
| `@fontsource-variable/newsreader` / Newsreader | 5.3.0 | SIL Open Font License 1.1 | <https://github.com/fontsource/font-files/tree/main/fonts/variable/newsreader>; font project: <https://github.com/productiontype/Newsreader> |
| `@fontsource-variable/atkinson-hyperlegible-next` / Atkinson Hyperlegible Next | 5.3.0 | SIL Open Font License 1.1 | <https://github.com/fontsource/font-files/tree/main/fonts/variable/atkinson-hyperlegible-next>; font project: <https://github.com/googlefonts/atkinson-hyperlegible-next> |

Newsreader carries this notice:

> Copyright 2020 The Newsreader Project Authors
> (<http://github.com/productiontype/Newsreader>).

Atkinson Hyperlegible Next carries this notice:

> Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors
> (<https://github.com/googlefonts/atkinson-hyperlegible-next>).

Both font packages include the following terms:

### SIL Open Font License 1.1

Version 1.1 - 26 February 2007

#### Preamble

The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership with
others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The fonts,
including any derivative works, can be bundled, embedded, redistributed
and/or sold with any software provided that any reserved names are not used
by derivative works. The fonts and derivatives, however, cannot be released
under any other type of license. The requirement for fonts to remain under
this license does not apply to any document created using the fonts or their
derivatives.

#### Definitions

"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may include
source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting, or
substituting -- in part or in whole -- any of the components of the Original
Version, by changing formats or by porting the Font Software to a new
environment.

"Author" refers to any designer, engineer, programmer, technical writer or
other person who contributed to the Font Software.

#### Permission & Conditions

Permission is hereby granted, free of charge, to any person obtaining a copy
of the Font Software, to use, study, copy, merge, embed, modify, redistribute,
and sell modified and unmodified copies of the Font Software, subject to the
following conditions:

1. Neither the Font Software nor any of its individual components, in
   Original or Modified Versions, may be sold by itself.
2. Original or Modified Versions of the Font Software may be bundled,
   redistributed and/or sold with any software, provided that each copy
   contains the above copyright notice and this license. These can be
   included either as stand-alone text files, human-readable headers or in
   the appropriate machine-readable metadata fields within text or binary
   files as long as those fields can be easily viewed by the user.
3. No Modified Version of the Font Software may use the Reserved Font Name(s)
   unless explicit written permission is granted by the corresponding
   Copyright Holder. This restriction only applies to the primary font name
   as presented to the users.
4. The name(s) of the Copyright Holder(s) or the Author(s) of the Font
   Software shall not be used to promote, endorse or advertise any Modified
   Version, except to acknowledge the contribution(s) of the Copyright
   Holder(s) and the Author(s) or with their explicit written permission.
5. The Font Software, modified or unmodified, in part or in whole, must be
   distributed entirely under this license, and must not be distributed under
   any other license. The requirement for fonts to remain under this license
   does not apply to any document created using the Font Software.

#### Termination

This license becomes null and void if any of the above conditions are not
met.

#### Disclaimer

THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF COPYRIGHT, PATENT,
TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE COPYRIGHT HOLDER BE LIABLE FOR
ANY CLAIM, DAMAGES OR OTHER LIABILITY, INCLUDING ANY GENERAL, SPECIAL,
INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, WHETHER IN AN ACTION OF
CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF THE USE OR INABILITY TO USE
THE FONT SOFTWARE OR FROM OTHER DEALINGS IN THE FONT SOFTWARE.

## Portal browser runtime

The production portal does not bundle a third-party end-user tool library.
Its browser code is limited to the bilingual catalog, navigation, disclosure,
status, and launch integration around independently maintained FOSS
applications. The self-hosted font files listed above are the only npm assets
intentionally copied into the browser build.

### Anubis MIT notice

The MIT terms below apply to the separately hosted Anubis challenge/gate
software. Copyright (c) 2025 Xe Iaso <me@xeiaso.net>.

> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in
> all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Build and test tools

These packages are development dependencies and are not intentionally shipped
in the production portal image. Their exact transitive versions and registry
artifacts are recorded in `portal/package-lock.json`.

| Component | Version | License | Source |
| --- | --- | --- | --- |
| Vite | 8.2.2 | MIT | <https://github.com/vitejs/vite> |
| TypeScript | 6.0.3 | Apache-2.0 | <https://github.com/microsoft/TypeScript> |
| ESLint / @eslint/js | 10.9.1 / 10.0.1 | MIT | <https://github.com/eslint/eslint> |
| typescript-eslint | 8.68.0 | MIT | <https://github.com/typescript-eslint/typescript-eslint> |
| Vitest | 4.1.11 | MIT | <https://github.com/vitest-dev/vitest> |
| Playwright | 1.62.1 | Apache-2.0 | <https://github.com/microsoft/playwright> |
| @types/node | 26.4.0 | MIT | <https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node> |

Development-only transitive packages additionally use MIT, Apache-2.0,
BSD-2-Clause, BSD-3-Clause, ISC, MPL-2.0, BlueOak-1.0.0, and OFL-1.1 licenses.
License-family counts are in `docs/licenses.md`; the lockfile remains the
authoritative name, version, and artifact resolution record.

## Current containerized services

Compose references pulled images by version and digest. Redlib is instead
built from an exact official source commit/checksum and digest-pinned builder
and runtime bases, then receives the tracked local redirect hardening patch.
Every application retains its own license. The deployed SearXNG runtime also
loads this repository's source-visible logging hook. Both modified network
services are disclosed below.

| Component | Pinned/reviewed version | License | Source | Modification status |
| --- | --- | --- | --- | --- |
| SearXNG | 2026.10.7-6671d89be, source commit `6671d89bede8c9fc108b17bb98916170f5657650`, + local log-redaction hook | AGPL-3.0-or-later | <https://github.com/searxng/searxng/tree/6671d89bede8c9fc108b17bb98916170f5657650>; local hook: `config/searxng/sitecustomize.py` | Official image unchanged; after recognizing a query marker, the locally authored hook discards the untrusted remainder of the rendered log record |
| Valkey | 9.1.1 | BSD-3-Clause; individual files can carry other compatible notices identified by SPDX metadata | <https://github.com/valkey-io/valkey/tree/9.1.1> | Unmodified image; persistence disabled and `/data` supplied as tmpfs by local runtime configuration |
| Anubis | 1.27.0, commit `d39e26cedcc96bea5e4915297c756e7eec74aaf7`, image `ghcr.io/techarohq/anubis:v1.27.0@sha256:8828275668b7bc675679f100970f9714f731388fbbf66ae94de8aca952e3fc4a` | MIT | <https://github.com/TecharoHQ/anubis/tree/d39e26cedcc96bea5e4915297c756e7eec74aaf7> | Unmodified official image; local policy/environment configuration only. Its first-party challenge UI is delivered on the Redlib origin |
| Redlib | polak14 fork commit `29f18352cf54be4ffe579f773552acd0c45cdd08` (2026-10-28), local image `utilibre-redlib:graphql-29f1835-20261029` | AGPL-3.0-only | <https://github.com/polak14/redlib/tree/29f18352cf54be4ffe579f773552acd0c45cdd08>; exact patches, locks and build recipe: `config/redlib/` | Native GraphQL listings, posts and comments; retained settings-redirect and native runtime repairs; local media/privacy/response limits, pagination sort and archive provenance corrections; Tokio 1.54.1 lock. Matching source: <https://tools.utilibre.org/utilibre-source/redlib-29f1835-utilibre-1-source.tar.gz>. This is a modified fork, not the official 0.40 release |
| Node.js portal runtime | 24.14.0 on Alpine 3.23 | Node.js MIT; Alpine packages retain their own licenses | <https://github.com/nodejs/node/tree/v24.14.0> and <https://github.com/nodejs/docker-node> | Official base image; application added in a new image layer |

`config/searxng/sitecustomize.py` is original integration code licensed
AGPL-3.0-or-later with the rest of this repository. Compose mounts it read-only
and places its directory on `PYTHONPATH`; Python loads it at interpreter
startup. It replaces the log-record factory so, after recognizing a rendered
`q`/`query` marker or URL query, the untrusted remainder of that record is
discarded before Docker receives operational logs.
The hook does not modify the pinned image on disk, but it changes the SearXNG
service's runtime behavior. Network users must be able to obtain the exact
project revision containing the hook and Compose wiring through
`SOURCE_CODE_URL`, as well as the pinned upstream SearXNG source.

Redlib's complete corresponding source is the pinned upstream tree plus the
tracked patch and Docker build/deployment material under `config/redlib/` and
`compose.yaml`. The locally built image is a modified AGPL-3.0-only work
offered over a network. `SOURCE_CODE_URL` must therefore expose all of that
material, including the exact Cargo lockfile and build instructions, at no
charge to network users. Preserve upstream copyright/license notices and mark
the redirect change as local; do not describe this image as an unmodified
official Redlib release.

The separately managed active services and their exact image digests are
listed in `deployment/utilibre/SOURCE_MANIFEST.md`. RSSHub is internal,
unmodified FreshRSS support and has no public route.

## Source-offer and attribution practice

- Before public launch, configure `SOURCE_CODE_URL` to the exact public source
  corresponding to the deployed portal revision. This supports the portal's
  AGPL section 13 offer to remote users.
- Keep this file with source and binary distributions. Preserve upstream
  copyright, license, and NOTICE files when redistributing third-party
  packages or container images.
- If an AGPL service is patched or its runtime is altered by locally loaded
  code, publish the complete corresponding integration/modified source and
  build/install scripts at no charge to network users, identify the change and
  date, and link that source from the public Software page.
- Valkey and Anubis use configuration-only integration. SearXNG's local
  `sitecustomize.py` hook changes runtime logging behavior even though the
  official container image bytes remain unchanged. Redlib is the other
  explicit exception: it is source-built with a local security patch and is a
  modified binary distribution/network service.
- Factual project names identify dependencies only. Do not copy upstream
  branding or imply affiliation.

## Apache License 2.0

```text

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```


drawDB 1.8.2-p1: upstream e4e696f2d2b1a17ac99ad1d062927582ff994a3c, GNU AGPLv3 (version scope unconfirmed).
Source, local patch and dependency notices: https://tools.utilibre.org/utilibre-source/drawdb-utilibre.tar.gz
Bookbinder JS 1.7.0-p1: upstream 7df532dc29f6bbf4204d62796f4ff537594f5097, MPL-2.0.
Source, local patch and dependency notices: https://tools.utilibre.org/utilibre-source/bookbinder-utilibre.tar.gz

## Browser additions, 9 October 2026

Moodist 3.1.1-p2 uses MIT-licensed code with three Utilibre-generated CC0-1.0 noise loops and ten recordings from Blanket at `775f2a767230a9681850d1b1e085be58656f1382`. Individual recordings are CC0-1.0, CC-BY-4.0, CC-BY-3.0 or dedicated to the public domain by their creators; they are not all MIT or CC0. The author, original source, Blanket editor and pinned checksum for each recording are in `deployment/toolbox/moodist-recordings.json` and the app's [sound credits](https://tools.utilibre.org/apps/moodist/sounds/RECORDING-CREDITS.txt). Files are redistributed unchanged from Blanket. The unmapped original Moodist recordings, radio and YouTube remain excluded. Source and build: https://tools.utilibre.org/utilibre-source/moodist-utilibre.tar.gz

SketchForge 3D 1.0.9-p1 is AGPL-3.0-only. The included OCCT component has separate LGPL terms and notices; corresponding wrapper and Open CASCADE sources are offered alongside the application. Source: https://tools.utilibre.org/utilibre-source/sketchforge-utilibre.tar.gz

ChartDB 1.20.1-p1 uses GNU AGPLv3; the upstream grant's version scope remains unconfirmed. Local assets, dependency corrections and removal of analytics/cloud/AI paths are in https://tools.utilibre.org/utilibre-source/chartdb-utilibre.tar.gz

See each dated deployment report for pinned revisions, dependency notices and limits of the performed checks.

## Account and household additions, 9 October 2026

- Spliit 1.29.0-p1 and Wishlist 0.67.1-p2: MIT, with small security, local-asset and deletion corrections described in their deployment records.
- KitchenOwl 0.7.10-p1: GNU AGPLv3 (version scope unconfirmed); pinned upstream plus layered dependency updates.
- Opengist 1.15.2: GNU AGPLv3 (version scope unconfirmed), unmodified pinned upstream image.
- linkding 1.47.0: MIT, unmodified pinned upstream image and supported settings hook.
- Vikunja 2.7.0: AGPL-3.0-or-later, unmodified pinned upstream Community image.
- ByteStash 1.5.14-p1: GNU GPLv3 (version scope unconfirmed), native authentication handoff and local-asset corrections.
- OpenResume 4f8255a-p1: GNU AGPLv3 (version scope unconfirmed), local static build without visitor analytics. Original replacement icons avoid redistributing upstream commercially licensed icon paths.

Corresponding source for modified builds is published as `<application>-utilibre.tar.gz` at https://tools.utilibre.org/utilibre-source/. Pinned upstream evidence and exact commits are in the software ledger and dated deployment records. Native installed dependency licences remain applicable.


Chitchatter 23b62a8-p1: GPL-2.0-or-later; native bittorrent-tracker 11.2.3: MIT. Gathio 1.6.7-p1: GPL-3.0-or-later; FerretDB: Apache-2.0; DocumentDB: MIT; PostgreSQL: PostgreSQL License. URL Parameter Cleaner 1.1.0-p1: MIT. Radicale 3.8.3: GPL-3.0-or-later; Calino 0.39.1-p1: MIT. Pinned sources, notices and local changes: https://tools.utilibre.org/utilibre-source/.

Razzia 3.1.0-p1 and Chhoto URL 7.8.3-p1: MIT. Local Chhoto assets include PureCSS 3.0.0 (BSD-3-Clause), qrcodejs fork 0.1.0 and punycode 1.4.1 (MIT). Pinned source and corresponding notices: https://tools.utilibre.org/utilibre-source/.

Unfurl 2026.10-p1: Apache-2.0; local vis-network and d3: MIT/Apache-2.0 and ISC respectively; DOMPurify: Apache-2.0 OR MPL-2.0. 13ft 0.5.0-public1: MIT. Both native fetch deployments use Squid 7.7 (GPL-2.0-or-later), whose corresponding source is included in their source offers. Exact assets and upstream notices: https://tools.utilibre.org/utilibre-source/.

Structables 0.4.5 — Private.coffee and contributors; GNU AGPLv3.
Source: https://git.private.coffee/PrivateCoffee/structables
Pinned revision: 4f10ce078543685db88d8ed57606aaa14fae84d9.
Utilibre integration: deployment/structables; includes MIT-licensed nh3 HTML sanitization.
Review and availability: docs/records/structables-2026-10-27.md.

## OpenTimestamps browser client

The portal packages the stamp and verify section of [opentimestamps.org](https://github.com/opentimestamps/opentimestamps.org/tree/aca83f5954b1846f27373cb0db62665433acf1b0)
(ISC per package.json), adapted for bilingual use, local verification and explicit calendar access.
The original client files and adaptation are in portal/ots-assets and portal/scripts/build-ots.mjs.
The separate [javascript-opentimestamps 0.4.9](https://github.com/opentimestamps/javascript-opentimestamps/tree/v0.4.9)
bundle is replaceable and licensed under LGPL-3.0-or-later. See /ots/ots-license.txt.
The hello-world practice files come from [opentimestamps-client](https://github.com/opentimestamps/opentimestamps-client/tree/f3a9e92e4dcb89ed93396d71ec808b3290a438c4/examples).
CryptoJS 3.1.9 and jQuery 3.7.1 retain their MIT notices at /ots/crypto-js-license.txt
and /ots/jquery-license.txt. Font licenses are listed above.

## Verify for Content Credentials

[Verify](https://github.com/contentauth/verify-site/tree/a09c33de417c4ed8f6ab4c621f0f802168dc910f)
is distributed under [Apache-2.0](https://github.com/contentauth/verify-site/blob/a09c33de417c4ed8f6ab4c621f0f802168dc910f/LICENSE-APACHE).
Copyright 2021–2024 Adobe and 2025–2026 The C2PA Contributors.
Utilibre adapted the local file workflow, locale handling, asset URLs,
trust lists and worker network restrictions. See deployment/c2pa/local.patch.
The browser uses @contentauth/c2pa-web 0.11.0 (MIT), including its worker and
WebAssembly module with [c2pa-rs](https://github.com/contentauth/c2pa-rs)
0.85.2 (Apache-2.0 OR MIT). The public trust lists come from
[c2pa-org/conformance-public](https://github.com/c2pa-org/conformance-public/tree/6a62ad7e16296be02d5700aa63a2dc155e973b4e/trust-list).
The portal includes the application and bundled dependency notices at
/credentials/LICENSES.txt. This independently hosted adaptation implies
no endorsement, membership or conformance certification.

### Fonts in the six fictional CV examples

The bilingual examples in `portal/public/examples/cv/` contain subsets of
Roboto Regular and Bold, version 2.137. Copyright 2011 Google Inc. The
original fonts name the [Apache License 2.0](LICENSES/Apache-2.0.txt). The
exporter embedded only the glyphs required for each example. The example
text is original Utilibre material.

The matching OpenResume font files have these SHA-256 digests.

- Regular `f0c02259614d7dd43a31a04c7e2d37a9189ba2b75112eb8dc60975b8e73b9bb9`
- Bold `c951309083579bd0c25c138db55c1b451b267e1c013214209e47cb29c8a73a8b`

For each of the twelve subsets, the font revision, original creation and
modification fields, bounding box, and the complete cvt, prep and fpgm
tables matched the corresponding original. Use the grant embedded in
those font files when reviewing this revision of the examples.
