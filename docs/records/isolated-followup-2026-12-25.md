# Recovery, security and browser checks, 25 December 2026

This follows the [earlier recheck](recheck-2026-12-25.md). The starting tree
was `fad2f1b6`. These results cover isolated tests and read-only inventory.
No service promotion, public source publication, live recovery, account
change or backup cleanup is part of this record.

## Recovery comes first

The local preview now reports aggregate reasons even when a class cannot
supply two replacements. A blocked review has no removal list. Missing
inventory has a null count. The planner, execution recheck and independent
upload and recovery requirements still apply. The test removes a receipt
in a fictional tree and checks the failed plan, the absence of a removal
list and the aggregate reason. Another test withholds inventory completely.

The [operator procedure](../../deployment/storagebox/RETENTION.md) covers
the eight blocked classes and the two separate approvals. Automatic local
expiry stays paused. Both languages on the portal now distinguish the
usual limits, the seven historical exceptions resolved on 22 December
and the present pause. Only publish this copy while it matches actual
operations. Review the saved configuration separately by 29 December.

## Isolated application checks

Use a fresh private directory under /var/tmp/codex for TMPDIR and caches.
Use only reviewed image IDs and fictional data. Keep production credentials
out of the environment. The browser probes need the portal's locked Playwright
dependencies and matching Chromium. No public sample is necessary.

| Application | Observation | Remaining gate |
| --- | --- | --- |
| FreshRSS 1.30.4 | PostgreSQL, four fictional users, OPML browser import and re-export, JSON and ZIP article round trips. Of 53 items, the default per-feed file held 50, the marked set five and the combined result 52 distinct articles. Repeat import preserved state. The enclosure was a link. The operator export with a larger bound held 53. Deleted recipients disappeared from the native user list, and the original retained 53 items. | No claim about unlimited browser exports, media archives or deletion from backup media. |
| Reactive Resume 6.0.0-p1 | The installed image exported an account ZIP. The individual résumé JSON and design reopened in a separate account. Checked editing, access boundaries and deletion. | Importing the whole ZIP as a résumé is unsupported. Recheck sign-in and recovery for the proposed dependency build. |
| LiberaForms | CSV, JSON and PDF from fictional, already decrypted answers passed on the selected renderer. | Retain the version warning until authentication, key recovery, attachments and deletion pass a native exercise. |
| Penpot 2.19.5 | Retain the earlier design-file check. | Still need a portable library, images and fonts, team sharing and account deletion. |
| CryptPad | Verified the editor archive integrity against the [newer upstream lock](https://github.com/cryptpad/cryptpad/blob/f48b74b81d5b43aa396c6a0d6bee008e0985fb2a/package-lock.json). Both reference directories, populated from that archive, matched 4.22.1. | The reference does not resolve the 4.25.2 LTS license failure. [Upstream support terms](https://ckeditor.com/docs/ckeditor4/latest/support/licensing/extended-support-model.html) and the [FOSS gate](../service-pack.md) preclude treating the old build as a supported fix. Preserve Markdown, existing data and the warning. |

Run these from the root with a local Docker socket and the disposable fixture
prerequisites. The Forms test uses the pinned local renderer and local PDF.js
assets. It must see only loopback.

```sh
python3 -IB deployment/utilibre/tests/check-freshrss-articles.py
unshare -n sh -ec 'ip link set lo up && node deployment/pack/check-forms-export-renderer.mjs'
node --test deployment/pack/cryptpad-editor.test.mjs deployment/storagebox/*.test.mjs
```

For the résumé exercise set UTILIBRE_RESUME_EXPORT_IMAGE to the reviewed
image ID, UTILIBRE_RESUME_EXPORT_REPORT to a new private report directory
and UTILIBRE_RESUME_EXPORT_PORT to a free loopback port. Run
`node deployment/expanded/check-resume-account-export.mjs`.

## Release candidates

The candidate builds used the previously selected runtime parents. Four
private source archives passed extraction and checksum checks. Review the
whole corresponding source offer, including base layers and third-party
components, before publication. Keep the existing public archives available.

- **VERT**. The upstream ignore file stripped LICENSE from the build
  context. The Dockerfile-specific allowlist restored the license and
  required inputs. A scratch BuildKit context export reproduced the
  omission and then passed. The packaged probe checks the served license
  against the extracted file and upstream digest. SvelteKit's millisecond
  build label caused 28 differences across two otherwise identical builds.
  Replaying the original label with the supplied, configuration-checked
  replay step produced an identical static tree. Give new content a new
  version. This says nothing about byte-identical container layers.
- **Markmap**. Node 24, locked graph and shared adapter. The packaged site
  passed 13 browser groups, including both languages, draft failure and
  recovery, Markdown and SVG, CSP, a 390 px viewport and editing after
  disconnecting an already loaded page.
- **Candlr**. Pinned Node 22.23.4, full Astro build, 14 tests and pruned
  production dependencies. Replaced the whole frontend in the fixture.
  The isolated browser, migration, rollback from the prior state and from
  candidate-written data, and reapplication passed. Six domutils matches
  disappeared, including two high, with no added matches. Check the real
  provider boundary separately.
- **Bookplate**. Pinned Node 24, standalone build and 82 tests. A repeated
  registration sequence hit the signup limit. With two established fictional
  identities, the candidate, rollback and reapplication retained the book
  across restarts. Login, logout, guest denial, account isolation, export
  ZIP signature, reload and deletion passed. Full ZIP restoration remains
  separate.
- **Actual, Rallly and Reactive Resume**. Sampled the running images. The
  Actual Axios version and résumé dependency versions still differ from the
  proposed graphs. An application bundle can conceal transitive versions.
  Preserve the earlier build evidence. Require the exact approved Actual
  parent, a native migration drill and a complete Rallly and résumé sign-in,
  callback, recovery and rollback rehearsal before changing any of them.

For browser candidates create a disposable read-only Nginx container with
the tool's actual CSP and configuration, no host ports, no runtime data
and `--network=none`. Use a disk-backed scratch mount for writable state.
Verify the container image, namespace and PID before entering it. From
that network namespace run one of these probes. Use the extracted web
tree ending in /build and the trusted old worker from the rollout record.

```sh
node deployment/toolbox/check-markmap.mjs --packaged
node deployment/toolbox/check-vert-build.mjs "$tree" "$old_worker" --packaged
```

| VERT on the candidate, both languages | Body bytes observed at the local relay | Browser transfer / decoded bytes |
| --- | ---: | ---: |
| Cold launch | 21,156,433 | 21,159,294 / 21,150,894 |
| Cold launch through JPEG to PNG | 21,381,468 | 21,385,229 / 21,375,929 |
| Repeat JPEG to PNG in the final ordinary-session run | 21,387,007 | 6,556,471 / 21,375,929 |

The previous isolated launch served 159,287,387 bytes, a reduction of
86.7% in cold response bodies. The repeat relay also counts background
requests, so do not equate its byte count with the browser's resource
timings. PNG dimensions and sampled pixels matched. Neither large engine
was required for JPEG. DOCX used one 52,892,061-byte Pandoc engine and MP3
one 32,232,419-byte FFmpeg engine. Both outputs were checked. The v3 worker
upgrade passed in both languages. No remote browser request was observed.
Retain the public 159 MB estimate until the running release is verified.

## Uptime Kuma driver rehearsal

The current MSSQL package requires tedious 19.x. The fixed driver requires
a coordinated update. The [preparer](../../deployment/maintenance/kuma-driver/prepare.mjs)
checks the exact parent and reuses the hash-bound installer and registry
signature check. The new package pair is mssql 12.8.9 and tedious 20.4.1.
Only the driver's type declarations use the newer Node type package.
The checked context matched the staged input files apart from comments.
The image loaded the SQL client and constructed a disconnected pool. An
empty SQLite fixture passed setup, login, saving a loopback monitor,
rollback, reopening and deletion after reapplication. No external
database or real monitor was contacted.

Use the local Docker daemon and a fresh private TMPDIR. Inspect the
parent again immediately before and after the build. Stop on any change.

```sh
dir=deployment/maintenance/kuma-driver
node --test "$dir/prepare.test.mjs"
context=$(node "$dir/prepare.mjs")
docker build --network=none --pull=false --iidfile "$TMPDIR/kuma.id" "$context"
node "$dir/rehearse.mjs" "$(cat "$TMPDIR/kuma.id")"
```

One high match disappeared in the candidate with none added. Four raw
critical matches remained. Production decisions are bound to their
original artifacts and must be reassessed for the replacement. Keep
the existing guard in `kuma-runtime.mjs`. Recheck every configured
monitor type including disabled ones, the daemon, identity, ownership,
mounts and status. Rehearse a configuration-compatible restore and
delivery with fake endpoints. Stop on changed monitor coverage, unexpected
delivery, a failed health check or a missing rollback point.

## Utilibre Select self-review

The [admission rubric](../select-rubric.md) applies to a whole task.
Keep the preview unindexed and empty. No selection or independent audit
is claimed. No new application, paid placement or invitation is proposed.

| Checks | Evidence | What still prevents a pass |
| --- | --- | --- |
| 01 free, 02 ads, 05 account | Guest search, JPEG conversion and mind mapping exercised without payment or login. | Review every optional path and the actual hosted pages. An optional author note is subject to the same tracking and placement checks. |
| 03 analytics, 04 tracking, 07 connections | Desktop and mobile EN/ES discovery observed only same-origin GETs, no WebSockets, no cookies and empty local and session storage at the end. Browser fixtures for both static apps reported no outside requests. | The discovery fixture substitutes the public config. Server logging, delivery intermediaries and production metadata retention still require evidence. |
| 06 source, 10 transparency | Licensed sources, tested archives, version-specific export warnings and explicit backup hold information. | Prove release and public source correspondence and verify the retention state and bilingual disclosures after activation. |
| 08 output, 09 access | Decoded image and media, DOCX content, editable map, browser keyboard and mobile regressions. | More reference cases, manual screen-reader and zoom tests, low-end devices and an independent editorial decision remain. |

## Order and stop conditions

1. Reconcile all 27 classes, review unresolved exceptions and verify two
   suitable replacements per class. Verify the complete v3 upload, the
   matching last attempt and a representative recovery. A changed plan,
   stale proof or shortfall keeps expiry stopped. Never backfill receipts.
2. Refresh the full security inventory after the retirements. Reopen
   expired decisions and check applicable fixes before reusing a priority
   report. Partial image scans cannot close a fleet issue.
3. Rebuild under reviewed pins with capacity headroom. Compare identity,
   fresh scans, source and the actual release scope for each application.
   For identity-dependent changes verify the provider and recovery paths.
   Keep the prior image, source and compatible database together.
4. After separate approval, publish corresponding source and promote one
   verified service at a time. Stop on unexpected requests, inaccessible
   exports, lost state, new login errors or changed permissions. Quiesce
   the service before reverting a coupled data and application change.
   Recheck the prior image with a compatible data copy before reopening.
   Record the running ID, smoke test, edge and rescan separately.
