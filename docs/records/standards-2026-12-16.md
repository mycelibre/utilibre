# Utilibre directory and project standards review, 16 December 2026

This records a repository review and public directory reads. No new listing,
account, verification badge or endorsement is claimed. No speed test, public
search query or third-party submission was made during this review.

## Public services

### SearXNG is already listed

[Request 941](https://github.com/searxng/searx-instances/issues/941) closed as
completed on 26 October 2026. The [registry](https://github.com/searxng/searx-instances/blob/master/searxinstances/instances.yml)
contained `https://search.utilibre.org` in Git blob
`f71cf80ca48a088127a43b7175b3286c638f60b8`. The [searx.space dataset](https://searx.space/data/instances.json)
at 13:14:37 UTC on 16 December also listed it and reported HTTP 200. This
supersedes the October pending note for this request. A directory observation
does not establish the health of every engine. Avoid a duplicate request.

### Librehosters metadata is live

The static [librehost.json](../../portal/public/librehost.json) describes the
project, available languages, contact, logo and policies. It uses the fields
seen in [Nomagic](https://nomagic.uk/librehost.json) and
[LibreOps](https://libreops.cc/librehost.json). The version field refers to
the metadata format. The operator is described as a noncommercial project
without claiming a registered legal form. The dates describe this document.
Update `dateModified` when revising it.

The [public route test](../../portal/tests/unit/seo.test.ts) checks JSON delivery
and fetches the local policy and logo paths on the test server. The [public metadata](https://utilibre.org/librehost.json) was served over HTTPS.
Before requesting inclusion, recheck the
[current format](https://lab.libreho.st/librehosters/librehost-api), especially
the contact URL format. The forge timed out from this environment, so current
schema validation, directory state and access remain unverified. If absent, the
[Librehosters directory](https://lab.libreho.st/librehosters/directory) takes a
merge request adding one entry to the existing `directory.json` object.

```json
{
  "Utilibre": "https://utilibre.org/librehost.json"
}
```

### LibreSpeed requires a separate capacity decision

The upstream [server list](https://github.com/librespeed/speedtest/blob/master/server-list.json)
did not include Utilibre at review time. The [submission form](https://librespeed.org/submit/)
requires the operator to confirm at least 1 Gbps, unrestricted traffic, capacity
for heavy usage and acceptance of public exposure. The shared Utilibre endpoint
has [connection limits](../../deployment/librespeed/nginx-server.conf) and
[removes cross-origin response permissions](../../deployment/librespeed/nginx-proxy.conf).
The two exposed test endpoints also omit the IP lookup present in upstream
server entries. Leave these protections in place. If the owner later allocates
a separately budgeted test endpoint, verify compatibility, bandwidth, privacy
and acceptable-use terms before making any attestation.

### Green Web Directory eligibility is unestablished

Green Web Foundation [lists eligible services](https://www.thegreenwebfoundation.org/tools/directory/services-offered/).
The hosted app catalogue does not appear to fit a published category. A
provider's verification does not by itself qualify Utilibre for a provider
listing. Ask the Foundation whether this service qualifies before applying.
Their [verification process](https://www.thegreenwebfoundation.org/tools/green-web-dataset/get-verified/)
requires a provider account, a matching service and supporting evidence of the
infrastructure's electricity sourcing. If eligible, document all relevant
providers and coverage dates, provide evidence privately and renew annually.
The [Green Web Check](https://www.thegreenwebfoundation.org/green-web-check/)
for a website is a separate lookup.

## Software project

### Awesome Selfhosted

The [contribution rules](https://github.com/awesome-selfhosted/awesome-selfhosted-data/blob/master/CONTRIBUTING.md)
require a first release **more than four months old**. The first commit on
2 September does not start this period. The first [release v1.0.0](https://github.com/mycelibre/utilibre/releases/tag/v1.0.0)
was published on 16 December 2026 at 14:28 UTC. Revisit eligibility on
17 April 2027 or later. A release date alone cannot establish eligibility.

A human must independently assess the installable project, confirm current
maintenance and installation instructions, check for duplicates and write and
submit any entry personally. The list excludes machine-generated contributions.
Do not automate a draft, submission, review or human attestation.

### OpenSSF Best Practices evidence

The [project search](https://www.bestpractices.dev/en/projects?q=utilibre) returned
no entries. The [application](https://www.bestpractices.dev/en/projects/new)
requires signing in. Use the [passing criteria](https://www.bestpractices.dev/en/criteria/0)
to assess the software in [mycelibre/utilibre](https://github.com/mycelibre/utilibre).
The project is the integration and portal described in the [README](../../README.md).
Hosting an independent application does not transfer its engineering evidence
or certifications to Utilibre.

| Area | Evidence to bring to the application | Still to verify |
| --- | --- | --- |
| Purpose and development | [Contribution workflow](../../CONTRIBUTING.md), [architecture](../architecture.md), [deployment](../deployment.md), [license scope](../licenses.md) | Confirm working installation on a clean environment and that a newcomer can submit and search reports. |
| Release history | [v1.0.0 and release notes](https://github.com/mycelibre/utilibre/releases/tag/v1.0.0) at `814387c` | Unsigned. Include upgrade impact and applicable vulnerability identifiers in subsequent releases. |
| Reporting | [Security policy](../../SECURITY.md), [security.txt](../../portal/public/.well-known/security.txt), [public issues](https://github.com/mycelibre/utilibre/issues) | The operator needs to verify response history, including initial responses within 14 days for security reports over six months. Keep correspondence private. |
| Build and tests | [Portal workflow](../../.github/workflows/portal-checks.yml), [repository workflow](../../.github/workflows/repo-checks.yml), [test instructions](../testing.md) | Attach the actual candidate check results and examples of recent features with regression tests. The workflows define checks. Their existence alone cannot establish that a release passed. |
| Analysis and security | [Maintenance process](../maintenance-replay.md), [TypeScript settings](../../portal/tsconfig.json), [ESLint configuration](../../portal/eslint.config.js) | Review tool coverage, unresolved warnings and fixes for the release. Developer knowledge, cryptographic practices and other attestations need owner evidence. |

### OpenSSF assessment on 16 December

The [Passing](https://www.bestpractices.dev/en/criteria/0) application
is open work. The portal and repository checks passed on deployed commit
`4ad0d27` ([portal](https://github.com/mycelibre/utilibre/actions/runs/49827290951),
[repository](https://github.com/mycelibre/utilibre/actions/runs/49827291176)).
The [testing follow-up](https://github.com/mycelibre/utilibre/actions/runs/49830979905)
at `5b84124` adds a 95% minimum for aggregate portal statements and branches.
The [contribution guide](../../CONTRIBUTING.md) requires tests for major changes.
Examples include [timestamp proofs](../../portal/tests/unit/ots-integration.test.js)
and [navigation recovery](../../portal/tests/unit/navigation-recovery.test.ts).

The public issue tracker was enabled and returned zero issues in all
states on 16 December. There is no public sample for measuring the share
of bug reports acknowledged. Review other channels privately. Do not
turn a zero denominator into a 100% response rate.

The operator still needs to check the reporting history, including initial
response times for private reports in the last six months, outstanding
confirmed issues and applicable release checks. Record the responsible
developer's secure design knowledge and assess cryptographic practices
against the criteria. Public checks cannot establish personal qualifications
or responses to private mail. Review the [reporting procedure](../../SECURITY.md)
and any required attribution to reporters before submitting.

- [Silver](https://www.bestpractices.dev/en/criteria/1) requires Passing.
  The [governance record](../../GOVERNANCE.md), [code of conduct](../../CODE_OF_CONDUCT.md),
  [roadmap](../../ROADMAP.md) and [portal assurance case](../portal-assurance.md)
  now describe roles, expectations and limits. Continuity within one week
  remains untested. Other open evidence includes release signing where
  applicable, repeatable builds for the full scope, coverage beyond the
  browser code and regression tests for at least half the bugs fixed in the
  preceding six months. Review the project scope and remaining criteria
  with the operator before any attestation.
- [Gold](https://www.bestpractices.dev/en/criteria/2) requires Silver, at least
  two independent significant contributors, a bus factor of two or more and
  independent human review of at least half of proposed changes before release.
  The public repository had no pull requests at review time. Multiple author
  labels do not establish independent contributors or reviews. Other open
  evidence includes reproducible builds, per-source-file notices, 90%
  statement and 80% branch coverage where measurable. A check on one browser
  bundle cannot establish reproducibility of the full project.

The FSFE licensing check and OpenSSF Baseline controls have separate criteria.
No project badge, owner attestation or external membership is claimed.

### What the portal measurements establish

Node 24.22.3, the committed npm lock and Vitest 4.1.11 with V8 coverage
produced these results in a network-isolated working copy. See the
[measurement procedure](../testing.md#portal-statement-coverage).

| Measurement | Covered | Total | Percentage |
| --- | ---: | ---: | ---: |
| Statements | 3,135 | 3,203 | 97.87% |
| Branches | 2,250 | 2,345 | 95.94% |
| Functions | 399 | 405 | 98.51% |
| Lines | 2,292 | 2,297 | 99.78% |

All 179 unit tests passed. A separate intentionally partial run of one
suite failed both thresholds as expected. The browser suite for `4ad0d27`
passed 112 checks across desktop and phone emulation. The 227 files under
`dist`, `server-built` and `server` matched by path and SHA-256 across
the same-environment rebuild and the staged image. The test-only follow-up
also produced the same file set. This comparison excludes image metadata,
other applications and builds on other hosts.

### Homepage release at 15:53 UTC

[Change f848ba7](https://github.com/mycelibre/utilibre/commit/f848ba7156cb4723343c52a8b71da73157ae9f25)
places both verification shortcuts below search on the [English](https://utilibre.org/en/#verify-files)
and [Spanish](https://utilibre.org/es/#verify-files) homepages. Both links fit
in the first viewport during the desktop and phone checks. Filtering removes
the shortcuts and keeps search results visible. In the first preview the
name OpenTimestamps broke across lines in a narrow button. The final card
uses a shorter action and names the application in the description.

The operator requested discoverability on the public homepage. Codex
checked localization, links, layout and the portal-only release path.
This was an assisted review. No independent human review is recorded.
The [portal checks](https://github.com/mycelibre/utilibre/actions/runs/49838201447),
[repository checks](https://github.com/mycelibre/utilibre/actions/runs/49838201411)
and [licensing comparison](https://github.com/mycelibre/utilibre/actions/runs/49838200994)
passed. The isolated run passed 179 unit tests and 114 browser checks.
Statement coverage reached 3,153/3,221 (97.88%) and branches reached
2,258/2,353 (95.96%) in the same scope as above. All 227 files matched
between builds and in the image. Sixteen release checks passed. The other
180 container IDs stayed unchanged. Both public homepages returned 200,
with both localized destinations present in the initial HTML.

### Public verification services

The [timestamp client](opentimestamps-2026-12-16.md) and
[image inspector](c2pa-2026-12-16.md) are live in both languages.
The OpenTimestamps branch is ready for operator review as a
[Members proposal](https://github.com/opentimestamps/opentimestamps.org/compare/master...mycelibre:add-utilibre-member?expand=1).
Utilibre operates a client and uses external calendars. It does not qualify
as a calendar operator on this basis. CAI membership requires a separate
decision by an authorized representative. Neither listing is confirmed.

[Keyoxide](keyoxide-readiness-2026-12-16.md) passed private container
tests with synthetic providers. Public provider behavior, edge access
and redistribution review remain open. The [BentoPDF signature trial](../../deployment/toolbox/signature-review/trial-2026-12-16.md)
passed the isolated application, image and rollback checks. The production
feature stays disabled pending the release assessment and approval. The
[staging witness](witness-2026-12-16.md#direct-staging-launch) now signs
on its dedicated VM. The operator confirmed the public About page. A
synthetic checkpoint passed through Caddy over its private address.
Network membership is pending personal submission. RIPE Atlas remains deferred.

### REUSE work and remaining rights review

The [developer guide](https://reuse.software/dev/) and [REUSE 3.3](https://reuse.software/spec-3.3/)
inform our file-level review. [REUSE.toml](../../REUSE.toml) scopes original
work under the [existing grant](../licenses.md) and records reviewed
third-party inputs separately. The [license directory](../../LICENSES/) now
covers the 35 license and exception identifiers used in the latest check. Keep the upstream
notices alongside distributed files.

FSFE REUSE 6.3.0 ran without network access on clean trees. Counts are for
files examined by the tool. A file missing both fields counts once in the
last column.

| Tree | Files checked | Copyright present | License present | Unresolved files |
| --- | ---: | ---: | ---: | ---: |
| `f53c2f0` | 4,895 | 3,420 | 3,369 | 1,527 |
| v1.0.0 | 4,898 | 4,425 | 4,389 | 510 |
| `a4e1dd8` | 4,916 | 4,768 | 4,735 | 182 |
| Follow-up after `f848ba7` | 4,926 | 4,839 | 4,835 | 92 |
| Dedicated Witness staging and source checks | 4,936 | 4,871 | 4,872 | 65 |
| Direct staging launch and reviewed licensing candidate | 4,946 | 4,946 | 4,946 | 0 |

**The clean candidate passed strict REUSE lint.** The last row uses
`e047f2b` plus only the changes in this review. The previous 65 gaps
covered 33 patches, 12 Go module declarations, 12 JSON files and eight
other inputs. See the [license review](../license-review.md) for the
upstream grants, mixed bundles and conflicting declarations. The identity
assets retain their [reserved terms](../../LICENSES/LicenseRef-Utilibre-Identity.txt).
The result covers file metadata. It grants no badge or legal clearance.

The preceding review resolved 27 files. These include six fictional CVs with
[Roboto subsets](../../THIRD_PARTY_NOTICES.md#fonts-in-the-six-fictional-cv-examples),
their two preview images, two public IndexNow proof files, twelve locally
generated Go checksum records, the musl distribution notice and four
copies of the Apache license text. The [ASF permission](../../LICENSES/LicenseRef-ASF-License-Text.txt)
applies to the license document. The associated software keeps its upstream
license. Each reviewed go.sum contained only module paths, versions and
checksums. This attribution does not cover the modules themselves.

For a clean checkout on Linux x86-64 with Python 3.12 or 3.13, Git and
libmagic, install the pinned tool in an isolated environment outside the
checkout. Only installation needs package access. Run from the repository root.

```sh
python3 -m venv "$HOME/.venvs/utilibre-reuse"
. "$HOME/.venvs/utilibre-reuse/bin/activate"
python3 -m pip install --only-binary=:all: --require-hashes -r scripts/reuse-requirements.txt
python3 scripts/check-reuse.py
```

The strict command exits nonzero while there are missing fields. Use
`reuse --no-multiprocessing lint --json` for the detailed inventory.
The [comparison check](../../scripts/check-reuse.py) takes
`--base /path/to/clean-prior-tree`. It fails for new missing fields by path
or lint errors in the candidate, including missing license texts. It reports
outstanding files even when the comparison passes. In an isolated test adding
a file without either field, the comparison detected both omissions. The
[proposed CI workflow](../../.github/workflows/reuse.yml) requires strict
lint on pushes to main and pull requests. It runs the comparison only
to help diagnose a failure. The original failure remains blocking.

### Source offers and release review

The [integration archive selector](../../scripts/publish-integration-source.mjs)
now includes REUSE.toml, the LICENSES directory and package.json. It checks
file modes and paths at the selected commit. Exercise it with
`node --test scripts/tests/integration-source.test.mjs` in isolation.
The publisher itself changes shared files and is excluded from testing.
The earlier isolated archive trial compared 4,971 regular files with the selected
source tree, including 31 license texts. The three tracked relay and TURN
settings files matched the previous revision byte for byte. Additional
environment files outside the example and public settings paths fail
the selection check. This comparison covers source contents only.

For BentoPDF, the retained running and candidate image identities matched
the [trial record](../../deployment/toolbox/signature-review/trial-evidence-2026-12-16.json).
The candidate source index was based on a different revision of another
service's entry. Replacing the whole index would also change Chitchatter.
The [offline checker](../../scripts/check-bentopdf-offer.mjs) compares
both archives, the license and the prior and proposed indexes. It stages
only the reviewed BentoPDF row over the exact observed shared index.
The old download must remain available during the cutover.

In an isolated non-root Linux environment with UID 65534 and only loopback,
use Node 24 and absolute paths in a new `/var/tmp/codex/` task directory.
BEFORE contains private copies of index.html, bentopdf-utilibre.tar.gz
and bentopdf-LICENSE.txt. OFFER contains the retained trial index, license
and versioned p2 archive. OUT must be absent. No live mounts are needed.

```sh
node --test scripts/tests/bentopdf-offer.test.mjs
timeout 45 node scripts/check-bentopdf-offer.mjs "$BEFORE" "$OFFER" "$OUT"
```

The previous index SHA-256 was
`ce1680ccd18ab0384cc9702f165ebe299f7f6cdb671a5e10fbf4e6abe8faa341`.
The merged review copy was
`37af1483721f78df0adfd6914ba1c36c45996b7270447b1274cbafd993743619`.
Exactly one row changed. Repeat the comparison on any drift. The 44 browser
checks belong to the previous trial. The current review covers source
delivery only. Keep the signature tool disabled pending a fresh candidate
assessment and release approval.

### Keyoxide notice review

In a local Python 3.11+ sandbox, use a copy of the exact 5.1.0 evaluation
source offer. Write the report outside the source tree.

```sh
timeout 45 python3 -IB scripts/keyoxide-notices.py "$ARCHIVE" >"$REPORT"
```

The [notice report](../../scripts/keyoxide-notices.py) validates the
archive and lockfile before classifying 877 dependency entries. It reads
regular members without extraction. A different archive failed the check.
The retained app, gateway and source archives matched their recorded hashes.

| Evidence | Entries |
| --- | ---: |
| Package includes a license or notice file | 819 |
| Shared [xmpp.js ISC notice](https://github.com/xmppjs/xmpp.js/blob/2f4a6920659f19308b48ce143936e83381e3fcba/LICENSE) matched for 0.13.1 | 24 |
| README contains grant text to review | 5 |
| Optional dependency omitted from this build | 7 |
| Matched by a supplemental notice in the candidate | 22 |

The [supplemental notice candidate](keyoxide-readiness-2026-12-16.md#supplemental-notice-candidate)
has zero unmatched entries. The original evaluation image still carries
the earlier source archive. Eleven of the 22 entries are development dependencies. The source
offer includes these too. Four packages without a manifest license field
have local MIT texts. A matching filename alone cannot establish that the
distribution includes every required notice. Keep the evaluation private
pending rights review, outbound traffic controls and a bounded test with
an operator-owned identity and real providers. See the [provider limits](keyoxide-readiness-2026-12-16.md).

### Badge and directory follow-up

The operator worksheet covers 67 Passing, 55 Silver and 23 Gold criteria.
It separates public evidence from decisions requiring a maintainer.
The [repository run](https://github.com/mycelibre/utilibre/actions/runs/49840072228)
and [licensing comparison](https://github.com/mycelibre/utilibre/actions/runs/49840072142)
passed for `e047f2b`. This review also proposes
[small first contributions](../../CONTRIBUTING.md#small-first-contributions).
The [OpenSSF developer resources](https://best.openssf.org/developers)
are guidance. No badge was submitted or awarded in this review.

No matching OpenTimestamps member request was found in the repository
search. Review the existing mycelibre branch before opening a single request.
Librehosters directory access timed out. Check membership and the current
schema before sending any change. All remaining directory decisions above
still apply. No announcements or applications were sent. The Witness staging
hostname is the only new public route in this follow-up.
