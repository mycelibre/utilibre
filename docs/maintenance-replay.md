# Repeatable repair maintenance

This is an **offline preparation and audit path**, not an updater or deployment
approval. It does not restart a service, change a running container, read secrets,
send mail, contact upstreams, or invoke an LLM. Keep the existing [source patch
ledger](../deployment/source-patches.json), [native maintenance procedures](../deployment/maintenance/README.md),
[expanded operations](expanded-operations.md), and [delivery checklist](../deployment/community/delivery-checklist.json).
The original [base deployment guide](deployment.md) covers only the first two
Compose projects and is not a complete inventory.

For the newer coverage counts, remaining patch backlog and runtime recovery,
see the [16 December 2026 maintenance record](records/maintenance-2026-12-16.md).
The October results below describe the earlier audit.

## Scope at 14 October 2026

| Layer | Recorded result | What it does **not** establish |
| --- | --- | --- |
| Inventory | 246 application/component/evidence rows, including 116 canonical/operational provider source records, 205 Compose declarations, 31 protected host-package entries and 24 patches outside the original ledger, now reviewed | These overlapping rows are not 246 applications. Recorded deployment status is not present availability or a live image identity |
| Exact source reconstruction | 89/89 pinned sequences, spanning 67 source-name groups, reconstructed and reversed in disposable Git object stores; baseline/output trees, changed paths, modes and SHA-256 locked | Behavioral correctness, current necessity, full builds or approved upgrades |
| Strict recipe replay | IT Tools token and OmniTools password repairs: pinned baselines, permitted files, exact patch/output hashes, baseline regression failures and patched behavior passes | Full browser journeys or byte-for-byte image reproducibility |
| Shared configuration | Root Compose hardening anchor: portal/SearXNG no-new-privileges and `cap_drop: ALL`; portal read-only root filesystem, rendered with synthetic values | The expanded Compose projects or the separate Caddy VM |
| Additional source reconstruction | 18/18 archive/vendor recipes pass, covering 23 additional patch files; one old Whisper candidate is explicitly superseded | The Grist companion was explicitly reviewed and corrected, not fuzzily reapplied. Native source extraction/reversal is not a package build |
| Existing offline regressions | 14/14 adapters pass in network namespaces with copied read-only inputs, including temporary-content backup policy and synthetic Restic retention/restore | Full application/browser journeys, a real account restore, Storage Box recovery or real provider behavior |
| Retained native artifacts | Four checks across three immutable images: Wallabag OTPHP (14 assertions), Wallabag private library (26 assertions, two fictional accounts), SimpleLogin vendor behavior (four groups), Grist image handling (native caller) | Current running-image identity, full real-browser workflows, proxy/media controls or image rebuild reproducibility |
| Separate security assessment | Pinned Trivy 0.75.0 and advisory snapshots run successfully with pinned bubblewrap 0.12.0; six source scopes and one retained image assessed | Findings remain open. Not a fleet-wide scan, exploitability determination or release clearance |

The generated matrix counts **91 rows with a captured recipe, 91 with verified
replay**, and zero with complete service-wide behavior/security approval. These
are overlapping component/evidence rows, not a claim about 91 distinct apps.
Partial behavior and seven declared assessment scopes are recorded separately.
The legacy scheduled-report field remains `not-assessed` because no production
fleet report was supplied; `candidateAssessments` contains the actual new scans.

The strict [policy](../deployment/maintenance/approved-repairs.v1.json) currently
contains three behavior/configuration recipes. The separate
[source replay lock](../deployment/maintenance/source-replay.v1.json) captures
all 89 existing ledger sequences with exact preconditions/postconditions. Its
approval scope is **historical source reconstruction only**, not build, behavior,
security or deployment approval. The [offline check policy](../deployment/maintenance/offline-checks.v1.json)
adds fourteen reviewed existing test adapters; it is not an executable command registry.

Six already documented adaptations missing from the old 83-entry ledger were
reconciled: FMD map policy, Whisper microphone/gain/noise, Wallabag application
hardening and OmniTools heading/logo semantics. Their build procedures and
`service-pack.md` provide the sequence; reconstruction verified it. Whisper
remains a hidden pilot. No application setting or visibility changed.

The [additional reconstruction policy](../deployment/maintenance/source-replay-extra.v1.json)
records all other 24 tracked patches. Together the policies account for all 113
tracked patch files: 112 reconstruct exactly and one is a superseded private
Whisper experiment. The Grist source companion previously mismatched the pinned
source's indentation. Its explicit correction retains the same two API changes
as the existing compiled adapter in `deployment/maintenance/js-closure/build.mjs`,
adds exact context, and records the superseded patch hash. A hash-pinned
TypeScript 6.0.3 compiler verifies the complete resulting source and compiled
output, accounting only for its generated import-binding name. The immutable
native-image check separately reproduces the old callback API failure, verifies
actual PNG dimensions through the Promise API, and rejects malformed input.
Repeated replay, wrong revisions, output drift and compiler/adapter drift are
tested. No fuzzy edit, revision change, new runtime patch or deployment occurred.

Archive inputs have exact checksums. Native DSC extraction occurs without network
access or build hooks. Two retained modified DSC inputs explicitly use
`already-patched` reverse/replay; these do not prove a fresh original vendor build.
Werkzeug's retained patch format uses the existing GNU patch path with
`--fuzz=0`, exact input/output hashes and complete reversal—not a fallback after
Git fails. The 31 host
package release procedures are referenced but not executed. Their installation,
migrations and guest-agent operations must never become blind replay steps.

## Run locally without production effects

On the Utilibre host, `/tmp` and `/dev/shm` use RAM. Use the retained
16 December inputs and a private mount namespace so even tools that hardcode
`/tmp` use disk. Run from the repository root with mount namespace privileges.
The output directory must be new. This example leaves the report in the
protected evidence directory and removes only its disposable workspace.

```sh
(
  set -eu
  umask 077
  evidence=/var/lib/utilibre-maintenance/maintenance-20261216-d9ed9090
  scratch=$(mktemp -d "/var/tmp/codex/replay-$(date -u +%Y%m%d)-XXXXXX")
  trap 'rm -rf -- "$scratch"' EXIT
  report="$evidence/replay-$(date -u +%Y%m%dT%H%M%SZ)"
  timeout 200 unshare --net --mount --propagation private -- \
    sh -ec 'mount --bind "$1" /tmp; shift; exec "$@"' sh "$scratch" \
    env -i PATH="$PATH" HOME=/nonexistent TMPDIR="$scratch" PYTHONDONTWRITEBYTECODE=1 \
    python3 scripts/verify-approved-repairs.py --sandbox-binary "$evidence/bwrap" \
      --artifact-cache "$evidence/inputs" --report-dir "$report"
  printf '%s\n' "$report"
)
```

The retained `bwrap` is the pinned 0.12.0 executable. Keep the Git checkouts
named in the ledger as well as `inputs/`, `source-members/` and `microstudio/`.
The hash-addressed cache covers historical temporary input paths. To recover
the util-linux packaging sources, verify the recorded source-offer checksum
and copy only the declared DSC and tar members under `./util-linux/`. For
SQLite, verify the offer and extract only `./sqlite/fts-upstream.patch`.
In an empty directory apply just `ext/fts5/test/fts5corruptA.test` with
`git apply --include`. Verify the test against its preimage hash. Recreate
the single-member archive with GNU tar using `--format=ustar --mtime=@0
--owner=0 --group=0 --numeric-owner --mode=0644` and the relative test path
without a leading `./`. Require the manifest archive hash before replay.
This tests only the compatibility edit to the SQLite test.

### Individual checks on a disposable development machine

From the repository root:

```sh
python3 scripts/tests/verify-approved-repairs.test.py -v
python3 scripts/tests/repair-coverage.test.py -v
python3 scripts/tests/repair-archives.test.py -v
python3 scripts/verify-approved-repairs.py --sandbox-binary /path/to/reviewed/bwrap
```

The final command runs exact source replay and the fixed offline adapters, and
prints a `/tmp/utilibre-repair-report-*` directory containing
`repair-audit.json` and `repair-audit.md`. Supply `--report-dir` to choose another
**new** location outside the source tree. Existing reports are not overwritten.
`patches.json` and private per-adapter logs retain individual outcomes. The
Markdown and JSON include the entire per-application coverage matrix, including
uncaptured/unverified entries and separate pass/fail states for offline and
native artifact checks. The report binds its completion time, coordinator and
adapter hashes, policy/input hashes and tool versions. `--security-report PATH` reads an existing
private scanner report and checks its stated freshness; it does not run or
refresh a scanner. `--freshness-hours` defaults to 48 and is bounded to 1–168.
Do not put private raw scanner reports in Git. The summary contains no finding
details, visitor data, credentials, or low-entropy secret fingerprints.

Use `--candidate-assessment component=/private/path/assessment.json` for each
new isolated assessment to include in the same coverage report. This verifies
the retained raw report hash, normalized findings and pinned engine/policy;
it never triggers a scan. Components must exist in the discovered inventory.
An assessment describes its hashed inputs, not the current running service.
Findings, malformed evidence, stale data and missing timestamps cannot pass the
requested assessment gate. Aggregate full-service approval remains false.

`--native-artifacts` explicitly enables the four fixed retained-image adapters.
The coordinator uses Docker to create and remove only its own disposable
containers: no pulls, network, capabilities, writable application mounts,
credentials or socket inside the container. Each has a read-only root, one CPU,
256 MiB memory/swap ceiling, 64 PIDs and a 16 MiB temporary filesystem. Component
checks have a 30-second deadline; Wallabag's private-library check has 60 seconds
and two additional bounded tmpfs mounts: `/app/var` (96 MiB) and `/app/data`
(16 MiB). The latter contains only its fictional SQLite database and native
test-generated key. No host data directory is mounted. Existing production
containers are not targeted.
Tests use only the hash-locked script and synthetic data. Without this option,
the audit does not open Docker's management socket (Compose rendering is local).

The two generator adapters read exact local Git commits into disposable stores
and write only temporary candidate/test files. A mismatched revision, origin,
patch checksum, changed-file set, baseline hash, output hash, or behavioral
check blocks the recipe. They recognize the existing patched source as
`already-correct` without touching it. Each baseline test must fail specifically
for its old insecure generator path; the patched candidates must generate usable
tokens/passwords and fail closed without WebCrypto. The shared Compose adapter renders
with synthetic values and no Docker socket. Both are fixed command adapters:
scanner output and manifest text cannot become shell commands.

The temporary object store and report need at least 2 GiB free. Each subprocess has a
deadline, process-group timeout cleanup, a 120-second CPU ceiling and 8 MiB
per-file/output ceiling. Git's object writes remain in `/tmp`;
the source repository, working tree and index are read-only inputs. The
candidate source is not installed or published. Reports are outside the scanned
tree so later source scans do not consume their own outputs.

Exit 0 means the requested **audit checks**, not release requirements, passed.
Exit 1 preserves a failed/missing check. `--require-complete` additionally fails
with exit 2 when inventory-wide behavior/security coverage is missing. It cannot
approve a release. The code-only audit now passes. Including the retained scoped
assessments still returns 1 because findings and evidence gaps remain. Earlier
failed receipts are retained, including the corrected Grist companion and
resolved backup-test isolation problem; they are not current failures.

### Prepare one existing source repair

```sh
python3 scripts/audit-source-patches.py \
  --prepare deployment/maintenance/go-leaf-final/patches/wakapi-go-security-20261011.patch \
  --output /tmp/utilibre-wakapi-candidate
```

This produces ordered patches, content-addressed changed-file blobs and a
`candidate.json` receipt. It is a reviewable source candidate, **not** a complete
image or installer. Deleted files are recorded explicitly. No source worktree,
index, application, account or data directory is changed. Exact full-sequence
reverse checks and repeat runs are tested. An already-correct source is reported
without patching it again; later local changes are not overwritten.

Archive/vendor recipes use the same command:

```sh
python3 scripts/audit-source-patches.py --prepare-extra wallabag-otphp10 \
  --output /tmp/utilibre-otphp-candidate
```

The output has the exact changed files and a `candidate.json` receipt, not a
complete source tree or runnable package. DSC recipes additionally require
`--sandbox-binary`. To relocate immutable source archives, supply
`--artifact-cache /private/source-cache` containing files named by their SHA-256
from the manifest. The original filename is restored for DSC extraction.
Git recipes require the recorded local repository/origin/commit. Retrieval is
a separate explicitly authorized step; neither audit nor prepare downloads
missing inputs. Some newly recovered archive paths are under `/tmp`, so retain
their exact bytes in the protected source cache before that temporary storage
is cleared. Never copy production credentials into it.

`--capture-lock /tmp/new-observed-lock.json` is an explicit evidence-capture step,
not the default audit or automatic acceptance of drift. Review its diff against
the existing ledger before updating the committed lock. A newer upstream commit
does not become supported merely by running capture.

## Security assessment remains separate

The existing [Trivy scanner](../deployment/maintenance/security-review.mjs)
already covers running image IDs, a host package snapshot, and selected source
lockfiles. It has deliberate gaps, including mounted data, some bundled static
assets, and the separate edge/Proxmox hosts. It downloads vulnerability data
on its **scheduled production path**; the offline repair path above never calls
it. The engine and its vulnerability DB have separate Apache-2.0 license files:
[engine](https://github.com/aquasecurity/trivy/blob/main/LICENSE),
[DB](https://github.com/aquasecurity/trivy-db/blob/main/LICENSE).
Trivy documents separate vulnerability/Java databases and check bundles;
misconfiguration check packs are not enabled by this vulnerability-only path.
[Database behavior](https://github.com/aquasecurity/trivy/blob/main/docs/guide/configuration/db.md).

OSV-Scanner has documented offline database operation, but is not installed or
required here: no demonstrated gap justified duplicating the current dependency
scan during this task. [OSV offline documentation](https://github.com/google/osv-scanner/blob/main/docs/offline-mode.md).
No Semgrep rule pack, Bandit, pip-audit or CodeQL dependency was added. Before
adding any of them, identify an uncovered language/artifact and pin both the
engine and FOSS-licensed rules/data separately.

The scheduled production Trivy report stores DB update time but **not a database
content hash bound to that run**. A fresh report is therefore `fresh-report-only`, never
an archived-replay proof or release clearance. To support exact historical
reassessment later, preserve the scanner binary, vulnerability and Java DB
snapshots with hashes, the exact image/source inputs, and the full private raw
report. New isolated assessments use
[the separate pinned policy](../deployment/maintenance/assessment-policy.v1.json):

```sh
python3 scripts/assess-repair-candidate.py capture \
  --cache /var/cache/utilibre-security \
  --binary /opt/utilibre/maintenance/bin/trivy \
  --output /tmp/utilibre-advisory-snapshot
python3 scripts/assess-repair-candidate.py scan \
  --snapshot /tmp/utilibre-advisory-snapshot \
  --input portal/package-lock.json --expected-type npm \
  --sandbox-binary /path/to/reviewed/bwrap \
  --context archived --output /tmp/utilibre-portal-assessment
```

Capture copies only the fixed engine/DB file allowlist, checks concurrent changes
and hashes the result. It does not fetch anything or modify the scheduled cache.
The snapshot budget is 5 GiB plus 2 GiB free headroom. Reports are mode 0600 inside
0700 directories; snapshots under `/tmp` are ephemeral evidence, not a backup.

Scanning requires a working [bubblewrap sandbox](https://github.com/containers/bubblewrap/blob/v0.12.0/README.md)
with namespaces. This assignment extracted the authenticated Debian
`bubblewrap=0.12.0-1~deb13u1` amd64 package into `/tmp`; it did **not** install a
host package. The package and executable checksums are pinned in the assessment
policy. An unknown executable or unavailable namespaces fails closed.
It exposes only the
copied input, pinned static scanner, read-only DBs and private output; no Docker
socket, host credentials or production mounts. CPU parallelism is one, Go's
memory target is 1 GiB (not a hard host memory quota), and scanner/wall timeouts
are 90/100 seconds. The sandbox binary and adapter hashes, scanner arguments,
input hashes and environment identities are recorded. The same pinned sandbox
isolates regression tests and native source extraction. Bubblewrap's source uses
[LGPL-2.0-or-later](https://github.com/containers/bubblewrap/blob/main/bubblewrap.c).

The fixed Trivy arguments disable telemetry, all downloads, check/rule updates,
VEX updates, automatic ignores and ambient configuration. Recognized code
manifests and previously exported image `.tar` files are supported; it never
exports running images. A missing ecosystem, empty inventory, missing OS packages,
malformed result, timeout or scanner failure is not a clean result. Native code,
SAST, binary linkage and other ecosystems remain explicit coverage gaps.
Filesystem dependency scans include development dependencies explicitly;
Trivy 0.75.0's image subcommand does not accept that flag and instead inventories
installed packages. A discovered flag incompatibility was fixed in the adapter
and regression-tested; its failed receipt was retained, not reported clean.

`--context archived` reuses preserved bytes even when old and never asserts
freshness. `--context refreshed` requires an independently and deliberately
refreshed snapshot within the policy's 48-hour advisory window; it does not
perform the refresh itself. Do not silently replace an archived snapshot.

`compare --before /path/before/assessment.json --after /path/after/assessment.json
--output /tmp/utilibre-comparison` verifies retained raw-output hashes and
requires identical engine, advisory snapshot, policy, scanner arguments and ecosystem. It preserves
all severities and duplicate occurrences; only ordering/volatile timestamps are
normalized. Newly/no-longer detected findings are not proof of exploitability or
remediation. All findings require scoped review; no suppression or acceptance is
generated. Existing production triage and expiry rules are left untouched.

## Execution classification and release boundary

| Invoked operation | Classification / side effects |
| --- | --- |
| Git object reads, catalogue imports, Compose render with synthetic values | Local inspection; no socket, fetch or production secrets |
| Exact patch sequence and fixed test adapters | Isolated preparation/test; disposable objects and fixtures only |
| Scanner capture | Local inspection plus explicit private evidence copy |
| Scanner matching | Separate sandbox-only assessment; no network |
| Opt-in retained-image component tests | Create/remove only disposable bounded containers, with a single read-only test-script mount and no network |
| Existing upstream review/live browser checks | Not invoked; need explicit targets/request budgets |
| Existing release, notification, indexing, migration and disk scripts | Not invoked or scheduled by this path |

The command wrapper clears inherited credentials/tool options, bounds output and
timeouts, and runs no shell supplied by manifests/scanner output. It is **not**
a general sandbox for untrusted build scripts. Builds and lifecycle hooks need
an isolated build environment; none are run on this production checkout.

## Later release interface

A separate, authorized release must select the exact prepared artifact,
recheck source/patch/output identities and service-specific behavior, assess
shared-service impacts, retain the previous image/configuration, and use the
existing service release procedure. It must not infer database rollback from an
image rollback. No deploy command is implemented here; `releaseApproval` and
`securityClearance` are always `false` in this audit report. A missing required
check, stale assessment, or changed file remains blocked until reviewed.

The existing SearXNG systemd job remains unchanged: around 02:20–02:30 UTC it
runs the guarded Python updater, including native checks and rollback. Its
14 October 02:23 saved result reported `updated`. This is ordinary scripted
automation, not Codex or an LLM. The new audit is **not yet wired into any live
timer or updater**; doing so is a production change outside this assignment.

To expand behavioral coverage, review a real existing repair, add its exact inputs,
permitted files/postconditions and test adapter to the versioned policy, then
prove baseline failure and candidate success in isolation. Retire a recipe
only after an upstream/native replacement passes the same functional and
privacy checks. One-off migrations, disk changes, credentials, notifications
and incident commands do not become replay recipes.

## Verification receipt and remaining work

14 October 2026: all 89 original sequence/output checks, three strict recipes,
14 offline adapters and four retained-image checks pass. All 18 additional
archive/vendor recipes pass, including the corrected Grist source companion.
All 35 runner/assessment/archive tests pass without skips (7 + 19 + 9). The
OTPHP candidate command produces the exact two source outputs. Repeated runs,
changed revisions/hashes/scope, malformed scanner output, missing tools,
timeouts, unsafe archives and owned-container cleanup are covered.

The passing code-only machine-readable and human-readable matrix is under
`/tmp/utilibre-maintenance-20261014-code-completion/`. The earlier matrix at
`/tmp/utilibre-maintenance-20261014-reviewed/` retains the then-blocked Grist
companion and the separate scoped assessments. The consolidated matrix at
`/tmp/utilibre-maintenance-20261014-code-and-assessment/` binds all seven existing
assessment receipts without rerunning or refreshing the scanner. It keeps the
assessment gate blocked rather than converting replay success into security
clearance. Raw evidence stays
private, outside source trees. The pinned advisory snapshot is
`/tmp/utilibre-assessment-snapshot-20261014-pinned-sandbox/` (3.2 GiB); an earlier
snapshot is retained separately, not silently overwritten. `/tmp` is ephemeral.
The extracted sandbox is `/tmp/utilibre-bwrap.20MHcY/extracted/usr/bin/bwrap`.
No host package was installed.

Wallabag's new `check-private-library.php` uses its existing Symfony
KernelBrowser, native login form with CSRF, Doctrine entities, access voters
and JSON exporter. Two independent cookie jars/file-backed test sessions each
authenticate and export their own synthetic saved article. Account B and an
anonymous client are denied access to account A's article and export. Exported
JSON is re-opened and compared. All 26 assertions pass. This uses an empty
tmpfs database created from native metadata, not a production schema upgrade.
It does not test article fetching, real browser cookies, proxy/image-cache
privacy, restore, or account recovery. Earlier fixture failures (missing
environment defaults and a normal empty-library onboarding redirect) are
retained as diagnostic evidence, not presented as production regressions.

| Assessed immutable input | Packages inventoried | Finding occurrences | Evidence under `/tmp/` |
| --- | ---: | ---: | --- |
| Portal lockfile, including development dependencies | 181 | 0 | `utilibre-portal-assessment-20261014-recorded/` |
| Retained Wallabag source lockfile | 271 | 2 | `utilibre-wallabag-assessment-20261014/` |
| Retained OmniTools source lockfile | 1008 | 161 | `utilibre-omnitools-assessment-20261014/` |
| Retained IT Tools source lockfile | 431 | 117 | `utilibre-ittools-source-assessment-20261014/` |
| Retained FMD Go module inputs | 35 | 1 (unknown severity) | `utilibre-fmd-assessment-20261014/` |
| Retained Whisper source lockfile | 435 | 60 | `utilibre-whisper-source-assessment-20261014/` |
| Retained Wallabag image, OS + installed PHP/Node packages | 295 | 3 | `utilibre-wallabag-image-assessment-20261014-checked/` |

These counts concern different source/artifact scopes and include build-only
dependencies where present. **They are not new counts of vulnerabilities in
running Utilibre services**, and cannot be compared with the older fleet triage
total. Source trees can precede later image overlays. In particular, Wallabag's
version-based OTPHP advisories remain visible despite the backport's 14 native
checks passing. Neither the scanner nor this audit automatically accepts them.
All severities and duplicate occurrences remain in the private raw reports;
no threshold, rule suppression or exclusion was added. The older lockfile-only
Wallabag receipt lacks the new completion/database timestamp pair, so its
freshness is explicitly unverified rather than manufactured.

Portal archived replay uses the same pinned snapshot and scanner arguments;
`/tmp/utilibre-portal-assessment-20261014-identical/assessment.json` records
unchanged normalized decisions. This is an
assessment-repeatability result, not byte-identical application builds.

### Exact remaining gates

1. Before releasing each affected application, run its original build and native
   user-journey gates against the exact candidate. Most rows have reconstruction
   or component evidence, **not complete application behavior verification**.
   Host package installation/guest-agent/database operations remain excluded.
2. Review the retained findings against the exact intended release payload,
   with current advisory data. Source-only tests, old triage, a fresh timestamp
   or passing backport tests do not grant security clearance. Unsupported
   languages, image extraction limits and missing runtime identities stay gaps.
3. Preserve reviewed source/advisory artifacts on a suitable private runner
   before temporary evidence expires. Activate any scheduler/release integration
   only with separate production authorization. The maintained scripts do not
   require an LLM.

For the separately authorized indexing check, see [SEO evidence](seo-growth.md#search-console-indexing-alerts--14-october-2026):
12 bounded public GETs found no current 403 from this VM; search noindex is
intentional. Google's current live inspection and an exact robots-blocked URL
remain external evidence, not something a spoofed bot header can verify.

No production configuration, service, retention, account, cache or secret was
changed. No deployment, publish, push, email or indexing submission occurred.
Rollback of this repository-only work means not adopting the new adapters;
it does not require rolling back a running service. Preserve unrelated edits.
