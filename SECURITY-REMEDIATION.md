# Utilibre security remediation brief

The goal is to bring open and overdue package findings to zero while keeping services available and their data intact. We prioritize critical and high findings, give overdue work priority within each severity, and favor fixes to the packages production actually uses.

## What counts toward zero

One finding is one advisory for one package version on one target, such as the host, a running container image or a tracked dependency lockfile. The same advisory can count on several targets. Repeated copies of the same version on one target share a queue entry. [Queue implementation](deployment/maintenance/build-queue.mjs)

The **12 December 2026, 13:53 UTC** production scan showed **5,225 open findings**. That total includes **2,236 overdue** for review, leaving **2,989** within their review window. There were **0 open critical** and **97 open high** findings, including **51 overdue high**. Remediation paused at 13:57 UTC with all 181 production containers running. [Pause record](/var/lib/utilibre-maintenance/fleet-ferret-cli-dec12-e6CY02V1/safe-pause.json)

**Closure — 13 December 2026, 01:59 UTC.** The current queue has **0 open and 0 overdue** findings across 13,878 dispositioned records: 4,190 `not-affected` and 9,688 `mitigated`. The 1,668 unique advisories cover 413 package names on 82 targets (81 images plus the host). Decisions are recorded in the local decision ledger and expire for renewal on **27 December 2026**; the ledger and evidence are also copied to the encrypted off-host repository. This closes the queue, not the advisories themselves: any rescan that changes an artifact digest or finding key reopens review.

## How a finding is resolved

1. **Verify what ships.** Match the raw production scan to the review queue from the same capture. Check the advisory against the exact package, its source and every shipped copy. For a shared library, check which version running processes have loaded.
2. **Prepare and test the fix.** Use an authenticated fixed release or backport the relevant upstream change. On an isolated copy, install and reverse the update, exercise ordinary application workflows, and verify that the previous version can reopen data written by the candidate.
3. **Protect the live service.** Verify the backup and rollback package or image. For a service replacement, test fresh requests and existing connections through the handover. Check health and data after deployment. If those checks fail, restore the previous version and keep the finding open.
4. **Verify the result in production.** Rescan the deployed target and match it to the new queue. If the scanner still flags a verified backport or the affected component is absent, record an exact `mitigated` or `not-affected` decision with evidence and an expiry. Raw observations stay visible. Missing scan coverage, affected processes still running old code, and unproven fixes stay open for review. [Review logic](deployment/maintenance/triage.mjs)

## Recent results

- **SimpleLogin** moved Flask, Werkzeug, Jinja2, Mako, IPython and setuptools to fixed releases while retaining SQLAlchemy 1.3 and Flask-SQLAlchemy 2.5.1. The new image passed the networkless native login/CSRF/sudo, CSV, OAuth, PGP, SMTP, API-job and dump/restore checks; a targeted scan shows 0 high/critical and 0 findings in the upgraded Python packages. Web, SMTP and jobs are live with zero restarts. [Evidence](/var/lib/utilibre-maintenance/simplelogin-framework-dec12/deployment-evidence.json)
- **Grist** updated all four shipped copies of `uuid` to 11.1.1. Its next production scan showed zero occurrences of CVE-2026-41907. [Grist scan](/var/lib/utilibre-maintenance/grist-uuid-release-20261212-70gsSXoA/evidence/uuid-fleet-2026-12-12T105325.869Z.json)
- **FerretDB** cleared all 11 findings in an isolated test. When a runtime configuration check failed during deployment, we restored the original image. All 11 findings remained open. [FerretDB rollback](/var/lib/utilibre-maintenance/ferretdb-maintained-dec12-7dnMTnJM/prerelease-S54dr8xJ/rollback-terminal.json)
