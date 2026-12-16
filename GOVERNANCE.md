# How Utilibre makes decisions

Utilibre is a maintainer-led hosting and integration project. The
[mycelibre account](https://github.com/mycelibre) owns the source repository.
The project operator makes final decisions on service scope, public policy,
releases and changes to production. The operator also handles private reports,
access grants, incident coordination, backups and recovery. No additional
release authority or independent reviewer is identified in this record.

## Proposing and reviewing changes

Anyone may open a [public issue](https://github.com/mycelibre/utilibre/issues)
or propose a [pull request](CONTRIBUTING.md) in Spanish or English. Describe
the problem, affected users and how to verify the result. Use the
[private reporting channels](SECURITY.md) for sensitive material.

The maintainer checks the proposal against the [software policy](FOSS_POLICY.md),
user privacy, available capacity, licensing and long-term maintenance cost.
Record important decisions and any remaining disagreement on the issue, pull
request or in a dated record. Reopen a decision when new evidence changes the
trade-off. The operator may decline or postpone an integration that cannot
be maintained safely. An accepted patch alone gives no authority to deploy,
change DNS, contact a third party or access production data.

Reviewers check the [contribution requirements](CONTRIBUTING.md) and report
which tests they ran. An automated check or AI-assisted review is never
recorded as independent human approval. A proposed maintainer needs an
explicit decision by the operator covering the role, access scope and review
date. Revoke unneeded permissions when the assignment ends.

## Continuity remains unverified

There is no demonstrated seven-day succession capability. An archive of
the repository or a VM backup cannot confer control of hosting or domains.
Before claiming continuity, the operator needs to do the following.

1. Obtain a willing successor's agreement and document their legal authority
   and recovery access privately. Cover source hosting, support channels,
   release signing, DNS, infrastructure and backups separately.
2. Rehearse on an isolated copy without sharing credentials. Have the
   successor open and close an issue, review and accept a change, build the
   result, verify its provenance and produce a test release within seven days.
3. Record the date, completed steps, elapsed time and unresolved blockers.
   Keep names of private contacts and recovery material out of public logs.
   Repeat after a change of maintainer or recovery mechanism.
