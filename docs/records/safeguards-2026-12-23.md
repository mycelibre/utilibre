# Maintenance handoff, 23 December 2026

Integration base 6d4fb18 includes the local Select preview above 0c2fe37.
Main e047f2b is a comparison point. The application checkout stayed on its
original branch. No installation, public traffic, upload or deployment was
part of this review. A passing fixture says nothing about production state.

| ID | Before | Evidence and current disposition |
|---|---|---|
| F01 | No-argument producer requested removals | Local producer and planner fixtures, rotation still requires supervised activation |
| F02 | Manifests could precede restore checks | Seven completion contracts, legacy generations held pending actual checks |
| F03 | Wrong-root archive passed | FreshRSS paired rollback simulated, database and VM exercises pending |
| F04 | 107 of 111 accepted | 111 of 111 in rendered Compose, separate synthetic activation and identity checks |
| F05 | No batch deadline or stale indicator | Partial, timed workers and stale UI tests |
| F06 | A second urgent issue could wait 12 hours | Fake mail and clock, required jobs and independent expiry checks |
| F07 | Missing task search terms | Benchmark in progress |
| F08 | Stale toolkit overwrite | Open |
| F09 | Draft URLs and incomplete cautions | Open |
| F09c | Repeated chunk reload | Open |
| F10 | Cold engine requests | Isolated measurement pending |
| F11 | Branch trigger and test inventory gaps | Local checks in progress, hosted CI pending |
| F12 | Release and build evidence mixed | Exact artifact checks pending |
| F13 | Different inventory scopes | Current validation pending |

Resume with Node 24, a private disk-backed TMPDIR, no network and
`node scripts/run-tests.mjs --list`. Separate live suites require operator approval.
