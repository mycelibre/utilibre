# Security maintenance procedures

The directories here group native repairs by affected component or advisory.
Their names record the release history; a `-final` or `-followup` suffix does
not mean that the files are unused. Release scripts and source recipes can be
shared by several running applications. Keep their paths stable for systemd,
review scripts, source archives and rollback records.

Start with the current [work queue](../../docs/work-queue.md) and
[update procedure](../../docs/updates.md). Each repair directory's README
describes its exact version, native checks, release receipts and rollback.
The [offline repair replay guide](../../docs/maintenance-replay.md) records the
strict reviewed-recipe gate, broader patch reconstruction, and explicit gaps;
it does not authorize production changes. Use `approved-repairs.v1.json` for the
strict behavior/configuration gates, `source-replay.v1.json` and
`source-replay-extra.v1.json` for exact source reconstruction, and
`offline-checks.v1.json` for the reviewed namespace-isolated test adapters.
`assessment-policy.v1.json` pins the separate scanner and sandbox; audits do not
download rules or advisory data. All retained active source patches now replay;
Grist's corrected companion and Wallabag's isolated two-account check have
separate evidence. Incomplete full-service coverage and security findings
remain explicit, not automatically waived.
The daily scanner is `security-review.mjs`; the upstream review is
`../../scripts/review-upstream-maintenance.mjs`. A scanner finding remains open
until its exact running payload has a reviewed disposition. Keep earlier
receipts as dated evidence even after a newer release replaces the image.

For a new upstream release, check whether it contains the local repair, repeat
the relevant native and application checks, and retire a patch only after the
replacement passes. See [source adaptations](../../docs/source-patches.md).

The [9 November checkpoint](security-20261109/README.md) records the pinned GLib
parser repair, approved static musl batch, ChartDB upgrade and remaining gates.

The [Go application source builds](go-source-updates/README.md) reproduce the Anubis and OpenGist compression updates, the Anubis archive-reader repair and the Wakapi OIDC dependency update.
