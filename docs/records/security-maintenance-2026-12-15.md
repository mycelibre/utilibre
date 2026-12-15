# Security maintenance — 2026-12-15

## Advisory review closure

`node scripts/review-upstream-maintenance.mjs` now reports 121 providers checked, zero unavailable and zero advisory reviews pending. `deployment/maintenance/advisory-reviews.json` gained exact runtime/file bindings for 30 previously flagged projects plus new entries for Gathio and Chitchatter. The review covers 519 published repository advisories. Most decisions were reconfirmed from earlier exact-version reviews; 41 advisories lacked a matching `{id, updated, affected}` decision and were assessed individually:

- Not affected by installed version or deployment shape: Wallabag (2.7-dev backports), Unfurl 2026.11.24, Chhoto (no API key), Vikunja 2.8.0, ByteStash 1.6.2, Actual (desktop-only and EnableBanking-unconfigured advisories), Rallly (no `ALLOWED_EMAILS`), Uptime Kuma (slim, not rootless), draw.io (cloud providers disabled), FreshRSS 1.30.4, PrivateBin 2.1.1.
- Mitigated with configuration/resource evidence: Actual sync-server secret logging (no `actual:secrets-db` debug, no bank credentials) and 16 Yopass advisories (Go server/Redis only, optional features disabled, bounded DoS limits).
- Fixed in this deployment: Gathio `GHSA-jqxh-6f63-q76g` and `GHSA-p8fq-wq84-9g4x`; Chitchatter `GHSA-h455-fgf2-4r8f`.

The security queue remains 13,977 items: 0 needs-review, 9,695 mitigated, 4,282 not-affected. The 9,992 decisions expiring within seven days are a renewal warning, not an unreviewed finding.

## Gathio

Backported the 1.7.1 unattend and JSON-escaping fixes; build and 17 unit tests passed. Image `utilibre-gathio:mongodb-srv-20261215-security` is live and healthy. See `docs/records/gathio-deployment-2026-10-09.md`.

## Chitchatter

Rebased the Utilibre patch onto upstream `7fe1aa18` (Trystero 0.27, no cross-room connection sharing). Typecheck, 953 unit tests and the production build passed. Live two-peer chat/file/microphone and private-room bypass checks passed. See `docs/records/chitchatter-deployment-2026-10-09.md`.

## Disk

Application free space was raised from 7.6 GiB to 60.6 GiB. Cleanup removed disposable BuildKit/dangling layers, unreferenced build workspaces, large binaries in historical scan workspaces while retaining every JSON proof at its original path, dated backups older than 30 days, and regenerable build caches. No running container, volume, current backup, source offer or current security evidence was removed.

## Remaining external action

Seven monitor alerts remain, all on the outside Uptime Kuma VM: Priviblur, LiveCodes, MicroStudio editor, MicroStudio preview bundle and Utilibre Vector are absent from the outside instance (95 of 99 expected monitors present). The two GitHub scheduled-run lines are suppressed automatically when the offsite heartbeats are healthy. On the outside VM, copy the current `deployment/community/external-kuma/targets.json` and `apply.py`, then run:

```sh
python3 apply.py --check --container YOUR_KUMA_CONTAINER
python3 apply.py --apply --container YOUR_KUMA_CONTAINER
```

`--check` must report 99 targets; `--apply` must report 99 added+reused and zero missing. Wait one check cycle and confirm `/status/utilibre`.

## Gothub camo 502s

The measured hour's 25 errors were all HTTP 502 responses on Gothub's `/camo/` image proxy. They were not caused by local CPU or memory pressure: during and after the investigation the app used 0.1–2.3% CPU and 15–86 MiB of its 256 MiB limit, and the gateway stayed below 3 MiB. GitHub's `camo.githubusercontent.com` returns 502 when it cannot fetch the third-party image behind a signed URL, and Gothub maps every non-200 upstream outcome except 404/410/429 to 502, so those upstream failures were passed through unchanged.

Two local defects amplified the failures and were fixed:

- `ProxyRequest` discarded upstream `Cache-Control`, `ETag`, `Last-Modified` and `Expires`, so browsers re-fetched every badge on every page view even though camo marks responses cacheable for 120 seconds.
- The gateway applied the 20 request/minute HTML limit to image assets. A 20-request burst against one camo URL returned four 429s before the fix; `/camo/` and `/user-images/` now use the asset zone with burst 40 and a 40-connection limit.

The proxy now forwards cache validators, marks error responses `no-store`, retries one fast upstream failure with a two-second retry budget, and logs only the upstream host and failure class (never the path or query). The Gothub app logs use a bounded `json-file` driver so future upstream failures are diagnosable. Image `utilibre-go-dec11-gothub:go1.26.12-xnet0.64.0-camo1` is live; the full Go test suite passed, all 12 badges on a repository page returned 200, and a 20-request camo burst returned 20×200.

To keep repeat outages from surfacing as user-visible errors, the proxy now keeps a bounded image cache: a two-minute fresh window, a six-hour stale window and an 8 MiB cap. If camo fails after a successful fetch, the last good image is served with `Warning: 110` and a 30-second cache lifetime, and the upstream failure is still logged. Live verification showed 0.09 s cached responses versus 0.39 s upstream, with all 20 burst requests returning 200.

While verifying the camo deployment's source offer, the public footer was found to link a dated 3 November archive that predated the hardening. It now points at the rolling `gothub-utilibre.tar.gz` with a per-deployment revision query, and `/utilibre-source/` sends `Cache-Control: no-cache`. The CDN cache rule still applies a four-hour edge TTL, so each deployment bumps the revision label; the revisioned archive was downloaded and its SHA-256 matched the published file.
