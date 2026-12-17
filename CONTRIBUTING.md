# Contributing

Contributions are welcome, particularly fixes that improve safety,
accessibility, bilingual parity, operational clarity, or upstream attribution.
Utilibre is a hosting and integration project, not a venue for original
end-user tool implementations.

## Small first contributions

These tasks can be done in a local checkout without service credentials.

- Pick one English and Spanish guide pair. Follow it with the supplied
  fictional example and correct one confusing step. Include the two page
  paths and the outcome you observed in your proposal.
- Pick a source file missing attribution in the [REUSE report](docs/records/standards-2026-12-16.md).
  Check its exact upstream version, quote the applicable grant in the review
  and link the original notice. Leave conflicting declarations open.
- Add one offline regression case to the
  [source archive tests](scripts/tests/integration-source.test.mjs).
  Run `node --test scripts/tests/integration-source.test.mjs` with Node 24.
  Use invented file names and keep the publication command out of tests.

## Sending a change

Open a [pull request](https://github.com/mycelibre/utilibre/compare) from
your branch or fork against `main`. Describe the problem, the expected
behavior, how you tested it and any deployment or data handling impact.
Link the relevant public issue if there is one. Follow [SECURITY.md](SECURITY.md)
for private reports.

Include new or updated automated tests for major functionality. For fixes,
exercise the broken case as well as a normal successful path where feasible.
Mention any checks that still need a separate environment. Use the existing
test suites and synthetic inputs wherever possible.

For new files, follow the [REUSE developer guide](https://reuse.software/dev/).
Check for an applicable entry in [REUSE.toml](REUSE.toml) or add accurate SPDX
headers or a scoped annotation and the applicable text under `LICENSES/`.
Preserve upstream credits and grants. Document the source of vendored assets
and patches so reviewers can verify their terms. The [REUSE check](scripts/check-reuse.py)
reports the full inventory and can compare a change against a clean base tree.

## Review and coding standards

Follow the [code of conduct](CODE_OF_CONDUCT.md) and [decision process](GOVERNANCE.md).
For TypeScript and JavaScript use the [project ESLint rules](portal/eslint.config.js)
and [strict TypeScript settings](portal/tsconfig.json). Use type-only imports
for types, avoid explicit `any`, respect the existing two-space indentation
and run lint and type checking before review. Use PEP 8 for new Python
code and the declared shell dialect for scripts. Preserve upstream style
and attribution when changing a vendored file.

Review the diff, the reason for the change and its scope. Check user-visible
behavior in both languages, keyboard and small-screen use, data destinations,
resource limits, error handling and rollback. Verify dependency and license
changes against the source. Require passing applicable automated tests,
resolve warnings and record any checks that still need operator access.
For a significant feature, include the automated tests in the same proposal.
Record the reviewer and any outstanding objections before release.

Small contributions include adding a regression case for a bilingual label,
checking a guide against its synthetic sample, or tracing a missing REUSE
notice back to the exact upstream file. Use fictional data and local tests.

## Non-negotiable service rule

Every visitor-facing capability must be provided by a complete,
independently maintained, self-hostable FOSS application, and Utilibre's
operation must remove a meaningful access barrier. Source availability, a
library, a browser API, or an npm package is not enough by itself.

Original Utilibre code may provide glue: catalog and navigation, localization,
status presentation, fixed routing, narrowly scoped credential-hiding
adapters, deployment policy, compatibility patches, tests, and documentation.
It must not perform the visitor’s underlying task. If no suitable upstream
application passes review, leave the capability unavailable.

Read [FOSS_POLICY.md](FOSS_POLICY.md) before proposing a service, and compare
the proposal with the current inventory in
[docs/services.md](docs/services.md).

## Proposing an upstream application

Before implementing anything, document and verify:

- the official project, independent maintainer, FOSS license, and supported
  complete self-hosting path;
- an immutable release, commit, image digest, or equivalent artifact;
- maintenance activity, required state and credentials, resource and bandwidth
  costs, data flow, logs, retention, localization, and external contacts;
- public-instance risks such as SSRF, open proxying, arbitrary redirects,
  registration abuse, scraping, unbounded storage, and relay abuse; and
- why operating the application provides enough public value to justify its
  maintenance and risk.

Then follow [the service admission procedure](docs/adding-a-service.md). Add
the reviewed provider to `portal/src/catalog/upstreams.ts` before adding a
launchable catalog entry. Browser-side applications must pass the same gate;
the fact that their task runs locally does not make them exempt.

## Portal, copy, and language changes

- Preserve semantic HTML, keyboard operation, visible focus, sufficient
  contrast, reduced-motion support, narrow layouts, and Spanish text expansion.
- Keep English and Spanish with consistent voseo at parity. Follow
  [docs/copy-style.md](docs/copy-style.md) and
  [docs/adding-a-language.md](docs/adding-a-language.md).
- State data handling, accounts, limitations, and errors literally. Credit the
  upstream application clearly; Utilibre hosts it but did not create it.
- Keep the typed catalog and provider registry as the source of truth. Do not
  create a second hand-maintained service inventory in application code.

## Validation

Run the checks appropriate to the change. For portal work, the expected set is:

```sh
cd portal
npm ci --ignore-scripts
npm run test:foss-policy
npm run lint
npm run typecheck
npm test
npm run test:e2e
```

The `portal-checks` GitHub workflow runs the policy, lint, typecheck, build and
unit checks for portal changes, with a 15-minute limit. It reports the result
alongside the normal host deployment process; it contains no release step.

Repository-wide checks (maintenance scripts, deployment files, the security
decision ledger) run from the repository root:

```sh
npm run check
```

This parses every tracked JavaScript module, validates all Compose files,
verifies the security decision ledger when it is present, rejects byte-identical
duplicate scripts, and runs the hermetic test suite. Tests that read live host
state under `/var/lib/utilibre-maintenance` or `/opt/utilibre` are listed in
`scripts/environment-tests.json` and run separately with `npm run test:host`.

Keep each commit scoped to one change. Multi-topic commits are hard to review
and impossible to bisect; the `Repository checks` workflow runs the same gate on
pushes and pull requests.

Service changes also require Compose validation, private functional checks,
resource observation, edge/firewall review, bilingual catalog verification,
and the public-path checks described in
[docs/adding-a-service.md](docs/adding-a-service.md). A green unit suite is not
a public-service security review.

Never commit `.env`, secrets, access tokens, generated runtime configuration,
databases, uploads, logs, or backup archives. Do not introduce hardcoded private
network addresses in a new service or source file. Some existing deployment
files contain RFC 1918 addresses that identify this installation's internal
routes. Preserve their working configuration when editing those files, and use
an existing bind or routing variable where it is supported. An exception for a
new literal address needs a documented operational reason and a review of its
exposure; an internal address is not a secret or an access control.

## AI assistance and rights

Disclose material use of generative tools in a contribution and review their
output before submitting it. By contributing, you must have the right to
license your original contribution under AGPL-3.0-or-later. Upstream code and
assets keep their original licenses; do not copy them into Utilibre without a
documented, compatible basis. See [TRANSPARENCY.md](TRANSPARENCY.md) and
[docs/licenses.md](docs/licenses.md).

Use the [public issue tracker](https://github.com/mycelibre/utilibre/issues) for
proposals and ordinary bug reports. Do not put credentials, tokens, private
keys, private infrastructure details, or other confidential material in a
public issue.
