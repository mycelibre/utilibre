# Security priorities

Before prioritizing, reconcile the selected image inventory against
scan coverage and review expiring decisions, applicable exploited advisories,
overdue actionable high findings and services holding saved work. Keep
original review deadlines. The [release evidence contract](records/safeguards-2026-12-23.md#release-evidence)
reports candidate progress separately. Neither a proposal nor a build
changes the security queue. Retain the existing advisory and runtime tests,
including the Kuma assertions.

The operational goals are zero confirmed exploitable critical issues and
zero overdue actionable high issues. An open scanner record alone cannot
establish exploitability. Track every overdue high and show the subset with
a listed fix separately. A backport, isolation or service withdrawal may
still be needed where the distribution lists no fixed version.

## Release checks

Historical stage totals can include releases whose individual test identities
remain unverified. For a portal switch through the shared release helper,
supply a current approval for the exact target and an independent observation
at each step. The reviewed plan binds the English and Spanish assets. Its
`languages.en` and `languages.es` entries each name a distinct `test` and
`probe` from the approved lists. Older portal scripts without this evidence
stop before activation. A rescan alone leaves external checks pending.

Use [releaseGroup](../deployment/maintenance/language-final/release.mjs)
for the portal. The [isolated examples](../deployment/maintenance/release-safety.test.mjs)
show the input and the expected order of operations.

1. Begin a fresh attempt with one portal row. Match its old and new images
   to the reviewed rollback and candidate pins. Confirm the approval,
   configuration, dependencies and matching source offer.
2. Run the isolated pilot. At each observation supply the phase, time in
   milliseconds, actual running image, build and local scope receipts,
   and both page results. Each result identifies the language, test, asset
   digest and outcome. Check the prior image against the current privacy,
   admission and withdrawal rules.
3. Observe the tested candidate, drain writes and check the drained state.
   Save the activation record and check again immediately before switching.
   Verify the running candidate and persist possible effects before the last
   check and explicit write acknowledgement.
4. On failure keep writes closed where possible. After activation begins,
   never rewind the data. A code rollback requires a fresh compatibility
   check with effects still held. Reconcile any uncertain write, failed
   persistence or changed pin before retrying.
5. Assess the exact running image, independently observed public probes
   and post-release scan separately. A local success can leave both checks
   pending. Record missing observations even when the previous image worked.

## Daily review

The private inventory is in `/var/lib/utilibre-maintenance/security-queue.json`.
The [report generator](../deployment/maintenance/priorities/priorities.py)
writes only `/var/lib/utilibre-priorities/security-priorities.json`. Read the
summary locally with the existing digest preview. For a fresh read-only comparison
with the running workload, use the repository command below. An incomplete
assessment exits with status 1. Running the generator without options publishes
the private report used by the scheduled service.

```sh
python3 -IB deployment/maintenance/priorities/priorities.py --preview
node deployment/maintenance/weekly-digest.mjs --preview
systemctl status utilibre-security-priorities.path utilibre-kev-refresh.timer
```

1. Check scan coverage and currency first. The report checks timestamps,
   package and finding identities, running image IDs, container names and
   host package versions. The existing queue builder separately verifies
   boot and runtime conditions. Investigate drift before trusting a count.
2. Review exact CVE matches against the [CISA catalog](https://github.com/cisagov/kev-data),
   even when the scanner labels the package low or a review exists. Check
   vendor applicability and aliases manually. The job downloads the full
   list and compares IDs locally. It cannot map GHSA, DSA or temporary IDs
   to CVEs. Absence from the list gives no assurance of safety.
3. Review confirmed issues, critical and high records. Within a severity
   consider available fixes, deadlines, host or port bindings and affected
   targets. A Docker host binding can be private. A container without a
   published port can still be reachable through a proxy. Check the actual
   request path, affected feature, permissions and data stored before deciding.
4. Use `sharedWork` to prepare common package updates. Check the operating
   system, ABI, architecture, provenance, downstream changes and each
   application's rollback. Keep the original finding keys and deadlines.
   `lastScanChange` compares advisory IDs in the open set across consecutive
   complete reports. Retirement, updates and decisions can all change that set.
5. Check `expiryUTC` and `receipts` before deadlines. Verify a review's
   technical basis and every current condition before a human records a
   new decision using the [review procedure](updates.md). A matching file
   digest does not establish that the finding is still mitigated.

### Uptime Kuma runtime checks

On every queue rebuild, [the Kuma check](../deployment/maintenance/kuma-runtime.mjs)
rechecks three temporary mitigations on the internal monitor. It runs only for
current, operator-reviewed records marked mitigated.

- For [tedious](https://github.com/advisories/GHSA-2mw9-3rwf-qwcg), read the
  monitor types in a read-only SQLite connection that includes recent WAL
  changes. Require at least one monitor and only HTTP or TCP port checks,
  including disabled monitors. No URLs, names or credentials are selected.
- For [sudo](https://security-tracker.debian.org/tracker/CVE-2026-150135),
  check that the remote logging daemon is absent and that neither TCP table
  has a listener on port 30343. No connection is attempted.
- For the MongoDB driver (CVE-2026-126837), require both of those checks
  under the same runtime identity. Keep the driver file review tied to
  the exact image. A runtime check alone cannot qualify a replacement.

The image must match the scan and serve only the expected role. Check the
container identity, health, start time, data mount and read-only root before
and after sampling. A failed service check or incomplete inventory reopens
all affected mitigations. A failed probe reopens every record that relies on it.
The guard leaves the private decision ledger, scan results, review deadlines
and expiries unchanged. Each rebuild takes a snapshot. Recheck before enabling
SQL Server monitoring, MongoDB monitoring or remote logging, even between scheduled scans.

Run the isolated tests with
`node --test deployment/maintenance/kuma-runtime.test.mjs`.

The receipt checker reads pinned local JSON files only. It recognizes
the primary evidence key with the package identity or role (`key-and-digest`
or `role-and-key`), a package-only record and a digest-only reference.
Inspect these last two manually along with records lacking pinned files.
For older `bindings.json` files indexed directly by finding key, the checker
compares the recorded severity, fix, package type, installed version, advisory,
image and sole container role. It also checks the proof format and requires an
empty package issue map. A changed severity can raise `check-binding` even
when the file checksum and finding key still match. This does not remeasure
the package files or change the recorded decision.
Treat missing, changed, unreadable, over-budget or mismatched evidence as
a priority for investigation. It cannot approve, suppress, renew or extend
reviews. The original security queue validator still fails on pending records.

## Shared SQLite packages

Run the following offline from a checkout. Supply the directory of the
four previously built Debian packages to check the actual archive digests.

```sh
python3 -IB deployment/maintenance/sqlite-final/shared_plan.py --archives "$packages"
```

The [shared plan](../deployment/maintenance/sqlite-final/shared_plan.py)
groups 18 staged images by their four pinned inputs. Kuma and Grist
require the specific preceding semver layers. Each application needs
its own paired comparison, recovery test and release decision. A matching
package does not establish that the process uses that library. Keep
the separate [SQLite instructions](../deployment/maintenance/sqlite-final/README.md)
and [release checks](maintenance-replay.md).

## Installation and verification

The refresh unit runs with a dynamic account. Only the public catalog
cache is writable. The separate local analysis runs in a private network
namespace and needs read access to the Docker socket and evidence.
Access to Docker is privileged. Only install reviewed code owned by root.
Neither job sends email. Existing monitoring and weekly mail include
aggregate counts. Previewing a digest sends nothing.

```sh
python3 -IB -m unittest discover -s deployment/maintenance/priorities
python3 -IB -m unittest discover -s deployment/maintenance/sqlite-final
node --test deployment/maintenance/priorities/context.test.mjs
install -d -m 0755 /opt/utilibre/maintenance/priorities
install -m 0644 deployment/maintenance/priorities/{priorities,refresh_kev}.py /opt/utilibre/maintenance/priorities/
units=(deployment/utilibre/systemd/utilibre-{kev-refresh.service,kev-refresh.timer,security-priorities.service,security-priorities.path})
systemd-analyze verify "${units[@]}"
install -m 0644 "${units[@]}" /etc/systemd/system/
systemctl daemon-reload
systemctl start utilibre-kev-refresh.service
systemctl enable --now utilibre-kev-refresh.timer utilibre-security-priorities.path
```

The timer refreshes at 05:25 and 17:25 UTC with up to five minutes of
jitter. The report runs on successful refresh and when the queue is
replaced. Check both unit results if a report is missing. A failed
download preserves the last valid cache. The feed is marked stale after
36 hours without retrieval or 14 days without a release. The digest
rejects stale reports and expired evidence. To pause this automation,
disable and stop the timer and path. The scanner, ledger and application
containers are independent.

## Retired readers

BreezeWiki and Rimgo were withdrawn on 22 December 2026 after persistent
upstream media failures. Both already had disabled launch links. They
had temporary caches and no persistent application volumes. Their names
were removed from the private `LISTED_SERVICES` configuration. The
existing gateways serve a bilingual HTTP 410 response and continue to
serve `/utilibre-source/`. No reader traffic goes to the upstream sites.
Do not remove the source archives, DNS, edge routes or firewall rules
as part of ordinary cleanup.

The old app containers are stopped. Compose excludes both under the
`retired-reader` profile and the gateways no longer depend on them.
Avoid `--remove-orphans` on these projects during rollback retention.
Rollback requires the original gateway files and dependencies in
`deployment/expanded/compose.yaml` and `deployment/community/compose.rimgo.yaml`
from revision `91b353b`. Restore only the reader sections. Check image pins,
firewall rules and the complete text and media workflow before restoring
traffic. Start the specific application first and then recreate only its
gateway. Restore the launch validation and catalog configuration only
after review. Do not start the whole expanded stack.
