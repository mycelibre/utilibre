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

### Librehosters metadata is prepared

The static [librehost.json](../../portal/public/librehost.json) describes the
project, available languages, contact, logo and policies. It uses the fields
seen in [Nomagic](https://nomagic.uk/librehost.json) and
[LibreOps](https://libreops.cc/librehost.json). The version field refers to
the metadata format. The operator is described as a noncommercial project
without claiming a registered legal form. The dates describe this document.
Update `dateModified` when revising it.

The [public route test](../../portal/tests/unit/seo.test.ts) checks JSON delivery
and fetches the local policy and logo paths on the test server. Before requesting
inclusion, verify the production URL from an external browser and recheck the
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

### REUSE work and remaining rights review

[REUSE 3.3](https://reuse.software/spec-3.3/) requires file-level information.
[REUSE.toml](../../REUSE.toml) scopes declarations to original integration work
under the [existing grant](../licenses.md), with file notices taking priority.
The [Apache SDK test](../../deployment/maintenance/go-closure/mcp_contract_test.go)
keeps its own license. [License texts](../../LICENSES/) cover the declared grants.
The only parser boundary added wraps a synthetic Linux header string in the
[fixture test](../../deployment/maintenance/closure-followup/headers-overlap.test.mjs).
The tested header and its assertions are unchanged.

The comparison used FSFE REUSE 5.0.2 on an isolated Git archive of
`2ef3d29516a0afd46eb346ca2d2842bfde7fecae`. The second pass added these
declarations, license texts, fixture comments, SECURITY.md, librehost.json and
the two new guide sources. This is a bounded comparison before the rest of the
release is assembled.

| Snapshot | Files checked | Copyright information | License information |
| --- | ---: | ---: | ---: |
| Initial | 4,837 | 45 | 2 |
| Scoped changes | 4,841 | 3,386 | 3,343 |

The second pass reports **1,498 files still missing information**. It finds no
missing license texts for detected SPDX grants. It still fails compliance.
The remaining review includes 213 patches, dependency locks and third-party
sources and notices. For each, identify the exact upstream file and grant,
retain original notices and distinguish local contributions. Resolve identity
asset rights with the owner. Applying the integration license across all files
would contradict the repository's exclusions.

Run the complete check again in a clean checkout of the intended release.
Its exit status remains nonzero while there are unresolved files.

```sh
reuse --no-multiprocessing lint --json
```
