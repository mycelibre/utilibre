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
2 September does not start this period. Neither the [public tags](https://github.com/mycelibre/utilibre/tags)
nor the [releases](https://github.com/mycelibre/utilibre/releases) contained an
entry at the initial check. If the first release is published on 16 December
2026, revisit on 17 April 2027 or later. Recalculate from the publication date
if it changes.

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
| Release history | [Git history](https://github.com/mycelibre/utilibre/commits/main/) | Supply the exact published tag and human-readable release notes covering upgrade impact and any applicable runtime vulnerability identifiers. |
| Reporting | [Security policy](../../SECURITY.md), [security.txt](../../portal/public/.well-known/security.txt), [public issues](https://github.com/mycelibre/utilibre/issues) | The operator needs to verify response history, including initial responses within 14 days for security reports over six months. Keep correspondence private. |
| Build and tests | [Portal workflow](../../.github/workflows/portal-checks.yml), [repository workflow](../../.github/workflows/repo-checks.yml), [test instructions](../testing.md) | Attach the actual candidate check results and examples of recent features with regression tests. The workflows define checks. Their existence alone cannot establish that a release passed. |
| Analysis and security | [Maintenance process](../maintenance-replay.md), [TypeScript settings](../../portal/tsconfig.json), [ESLint configuration](../../portal/eslint.config.js) | Review tool coverage, unresolved warnings and fixes for the release. Developer knowledge, cryptographic practices and other attestations need owner evidence. |

### OpenSSF assessment on 16 December

Aim for [Passing](https://www.bestpractices.dev/en/criteria/0) first. The portal
and repository checks passed on the last runtime change, `f53c2f0`
([portal](https://github.com/mycelibre/utilibre/actions/runs/49816327173),
[repository](https://github.com/mycelibre/utilibre/actions/runs/49816327343)).
The two new integrations have browser tests and the contribution guide
describes pull requests and test expectations. Check private report history,
maintainer knowledge and the remaining project-specific requirements before
attesting. The public tracker alone cannot establish response times for private
reports.

- [Silver](https://www.bestpractices.dev/en/criteria/1) requires Passing.
  Missing evidence includes a published governance model, code of conduct,
  one-year roadmap, a documented assurance case and a way to restore issue
  management, change acceptance and releases within one week of losing any
  one maintainer. A solo project can plan for continuity. A backup of the VM
  alone does not grant another person authority to run the project. Verify
  repeatable builds, release signing where applicable, at least 80% statement
  coverage where measurable and regression tests for at least half the bugs
  fixed in the preceding six months.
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

### REUSE work and remaining rights review

The [developer guide](https://reuse.software/dev/) and [REUSE 3.3](https://reuse.software/spec-3.3/)
inform our file-level review. [REUSE.toml](../../REUSE.toml) scopes original
work under the [existing grant](../licenses.md) and records reviewed
third-party inputs separately. The [license directory](../../LICENSES/) now
covers the ten identifiers detected in the candidate. Keep the upstream
notices alongside distributed files.

FSFE REUSE 6.3.0 ran without network access on clean trees. Counts are for
files examined by the tool. A file missing both fields counts once in the
last column.

| Tree | Files checked | Copyright present | License present | Unresolved files |
| --- | ---: | ---: | ---: | ---: |
| `f53c2f0` | 4,895 | 3,420 | 3,369 | 1,527 |
| v1.0.0 candidate | 4,898 | 4,425 | 4,389 | 510 |

**Full compliance remains open.** Of the 510 files, 207 are patches and 86
are Go module and checksum files. Others include mixed bundles, lockfiles,
notices and identity assets. Verify the precise revision and upstream terms
before extending any declaration. Brand rights remain reserved. Where bytes
differ from the original, record both the original and the local contribution.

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
a file without either field, the comparison detected both omissions. CI runs
the comparison on pushes to main and pull requests without activating services.
