# Utilibre search and traffic foundation

Current inventory and checks: [catalog SEO review and October 10 performance release](records/seo-catalog-2026-10-09.md).
The live loading improvement, repeatable lab measurements, rollback and dated
IndexNow notification receipts are recorded in that review. Its older ownership
rejections are historical, not the latest notification result.
Earlier entry-point work includes [10 October everyday collections and guide discovery](records/ux-friction-2026-10-10.md#everyday-collections-and-easier-guide-entry--october-10),
including six localized collection pages, share previews, voluntary outreach drafts
and the remaining Search Console/real-phone checks. No visitor analytics added.
The release counts and measurements below are dated historical checkpoints.

## Search reporting and task pages — 23 December 2026

The private weekly report now covers the 20 bilingual task URLs released
on December 22. Its route test compares the exact paths with the [task
index](../portal/src/pages/task-index.ts). The report keeps the two
weekly page tables separate from the domain totals. It lists a page's
change only when Google returned that page in both periods. Review the
one-week-only lists before drawing conclusions about a change in visibility.

The first API report ended on December 21. It gives a baseline for the
task pages. Both 28-day periods can fall entirely after the December 22
release from February 16, 2027 at the earliest. Move the comparison later
for pages crawled later. The 10 optional inspections still cover the
earlier public URLs. Inspecting a URL reads Google's indexed version.
Internal tests verify that each task page declares its canonical and both
language links, appears once in the sitemap and permits indexing.

The LibreSpeed entry pages use distinct English and Spanish titles,
descriptions and canonicals. Both link to each other with hreflang, with
English as the default. The HTML for `/index.html` points to the English
root. Treat these changes separately from the December 22 task pages.
Leave the measurement endpoints, origin checks and response limits intact.

## Search discovery release — 20 December 2026

The application VM activated [dcaf53e](https://github.com/mycelibre/utilibre/commit/dcaf53e248363bd233161516df2874f283684b2d)
at 23:38 UTC. The earlier export ends December 15, so it cannot measure
either this release or the December 17 changes. Use the first complete
Pacific day after recrawl for a follow-up comparison.

The origin served four practice links per language, the Kittygram warning,
the corrected privacy links and a 210-URL sitemap. The 227 portal files
matched two isolated builds and the deployed image. All 183 unit tests,
26 SEO policy checks and 114 desktop and mobile browser tests passed.
JSCAD's two-file exercise produced an identical 12-triangle ASCII STL in
staging and on the deployed origin. Only the JSCAD entry document changed
in the shared static site. The private report adapter passed its offline
fixtures. No timer, indexing request, public edge rule or tracking changed.

The portal was the only container recreated. The prior image, JSCAD entry
document and report adapter were retained. Offline comparison found the
same package findings in the two portal images. Security review remains
separate. These origin checks do not establish public crawlability.

For the December 17 and 20 releases alone, February 14, 2027 is the
earliest possible end date for two full 28-day periods. Move it later when the
first confirmed recrawl for a page is later. Inspect each canonical page
separately. A later report date cannot confirm a recrawl.

### Rebuild and follow-up

- Keep the bilingual guide paths stable. The homepage links to the résumé,
  Markdown, Glyphr and JSCAD practice files through the corresponding guides
  when the required services are configured. The related links in each guide
  use the same language. Check them in the server HTML before hydration.
  OmniTools shortcuts share the main OmniTools transparency record.
- Stage JSCAD from the existing pinned checkout with
  `node deployment/creative-batch/jscad-prepare.mjs --stage "$new_absolute_dir"`.
  The parent must exist and the target must be new. Omitting `--stage`
  uses the original deployment path. Verify only the entry document changed
  and run `deployment/creative-batch/check-tasks.mjs jscad` with Node against
  the isolated origin. Set `UTILIBRE_TEST_REPORT_DIR` outside the checkout.
  Preserve the edge access rules, CSP, source offer and disabled remote proxy.
- The private performance watchlist includes the two language variants of
  the revised guides and the Spanish employment handout's three destinations.
  Keep the approved count of optional inspections unchanged. Use a reviewed
  copy of the adapter as described below. An older filtered export cannot
  supply the new rows. Missing rows do not establish zero traffic.
- Compare two complete 28-day periods after release and recrawl, separating
  each canonical guide from its application. Use search impressions, clicks,
  CTR and position. Never substitute Cloudflare requests for people, join
  country and page marginals, or use campaign parameters on shared guides.
  Evaluate search reach separately from whether an exercise works.

Run `node deployment/community/check-kittygram-delivery.mjs` on the application
host to read the previous UTC day's existing aggregate post counters. Exit
1 flags a majority of failed post lookups, 2 means the sample is unavailable,
and 0 means the observed sample did not cross the review threshold. Counters
are memory-only and may cover only part of a day. No profile, client,
content, URL, notification or upstream probe is involved. Keep the portal
warning while post retrieval is unreliable. Review fresh, cached, stale
and failed counts over multiple complete days before changing the label.
Kuma's homepage probe measures reachability only. Keep the upstream cooldown
and ntfy limits. Check retry behavior before interpreting HTTP 429 as abuse.

Run `node deployment/community/check-kittygram-delivery.mjs --metadata` to
diagnose the current UTC day. It reads nine existing aggregate counters once
from the local cache. Compare upstream attempts and outcomes with local
cooldown, request budget and guard availability counts. A request can still
be in flight or lack a recorded outcome. These totals cover multiple routes,
so keep them separate from post deliveries and visitor counts. Exit 0 means
the counters were readable even if every call was suppressed. Exit 2 means
missing or inconsistent evidence. Leave the upstream limits in place.

The December 20 Kittygram repair also counts failed post lookups by fixed
category. Limited includes local waits and remote rate limits. Missing
includes invalid shortcodes and unavailable content. Denied covers blocked
or private responses. Unavailable includes transient network failures.
Other covers unexpected errors. Unclassified preserves earlier observations
that lack detail. These are requests, including bots. They cannot establish
a visitor count or the cause of an individual failure.

To follow a rollout from a specific time, save a baseline in a private
maintenance directory. Run the second command again after 24 and 48 hours
using that same file. Set `evidence` to an existing private directory.

```sh
umask 077
node deployment/community/check-kittygram-delivery.mjs --baseline > "${evidence:?}/kitty-start.json"
node deployment/community/check-kittygram-delivery.mjs --since "${evidence:?}/kitty-start.json"
```

The baseline command returns 0 when it can take a sample. The follow-up
uses the daily exit codes above. It subtracts earlier requests on the first
UTC day and includes each subsequent day once, up to 72 hours after baseline.
A missing day, restarted cache, decreasing counter or empty interval yields
`unknown`. An eviction and refill between samples can still hide a gap.

## Search landing pages — 17 December 2026

The December 17 Search Console export ends December 15. Use it as a baseline.
After recrawl, compare equal 28-day periods by page, position and query mix.
Check the selected canonical in URL Inspection. Clicks alone cannot tell us
whether a speed test ran or a document was opened.

- LibreSpeed accepts cross-site browser navigation to `/`, `/index.html`
  and `/es.html`. Keep the origin, framing and measurement restrictions.
  Run the existing full speed test only in a lab with an explicit traffic
  budget. Its first step follows a simulated external result in Chromium.
- Both draw.io language selectors use one HTML document. Reapply
  `deployment/toolbox/version-drawio-config.mjs` on the extracted web root
  before packaging. The adapter verifies its loader and canonical inputs.
  The only canonical is `https://draw.utilibre.org/`. Keep editor parameters
  out of metadata. Preserve the upstream source and licence links.
- The dedicated Glyphr nginx configuration changes the title only on the
  entry document. Check the original description and both font exports with
  `deployment/creative-batch/check-tasks.mjs glyphr` against a local fixture.
- The portal redirects document requests on the exact www alias to the
  configured HTTPS origin. Forward the original Host through the existing
  edge. Keep health checks, APIs and private previews separate. Verify
  `/es/guias/abrir-con-utilibre` and `/en/guides/markdown-html-pdf` on both
  hosts after edge changes. Redlib and the link checker share the bilingual
  guide. Preserve the established English URL `/en/guides/open-with-utilibre`.

### Weekly Search Console report

Use the [offline adapter](../scripts/search_console_windows.py) with the
unfiltered English **Web** performance ZIP for the Utilibre domain property.
Verify the property and export date at the source. The CSV headers alone
cannot establish who produced the export. Keep the ZIP in private storage
outside the checkout. The adapter opens only Chart, Pages, Countries and
Filters in memory. It never extracts files or opens the query table.

```sh
umask 077
python3 -IB scripts/search_console_windows.py "$export_zip" > "$private_report/report.md"
python3 -IB scripts/search_console_windows.py "$export_zip" --json > "$private_report/report.json"
python3 -IB scripts/search_console_windows.py "$export_zip" --aggregate week > "$private_report/counts.json"
node scripts/report-search-aggregates.mjs "$private_report/counts.json"
python3 -IB scripts/tests/search-console-windows.test.py
```

Use a fresh private output directory. Discard incomplete outputs if a
command fails. The adapter compares two adjacent seven-day windows and
two adjacent 28-day windows in Pacific time. It requires 56 consecutive
dates and preserves explicit zero days. Position is an estimate weighted
by impressions because Google rounds daily values. The exported page
and country tables cover the **entire** export. No per-week page or
country counts can be recovered from them. Never infer that a particular
person in Guatemala visited a particular guide.

The report keeps reviewed service roots from the [monitor inventory](../deployment/community/external-kuma/targets.json)
and fixed public pages in `WATCH`, including `TASK_PATHS`. It discards arbitrary paths, document
links and parameters. The only approved query strings select the two
draw.io languages. Review pages in positions 4–15 and those with at least
100 impressions and CTR below 1%. These thresholds select pages for
review. They do not predict how many clicks a page should receive.

#### Read-only job on VM 144

The [service](../deployment/maintenance/utilibre-search-console.service) and
[timer](../deployment/maintenance/utilibre-search-console.timer) were
installed on VM 144 on December 23. The timer runs on Mondays at 15:00 UTC. They use the existing private operator reader under
`/var/lib/utilibre-maintenance/search-console`. Keep that directory and its
`reports` directory root-only (0700). Install reviewed copies of
`search_console_windows.py` and the public inventory as `targets.json` there
at 0600. Keep credentials and the reader out of Git. Do not execute code
from a writable checkout in the privileged job.

After confirming restricted property access and an approved request budget,
the reader's `weekly` mode calls `collect(post, allowed, today)` with a
read-only authenticated transport, `public_pages(targets)`, and today's
Pacific date. One authorization exchange and at most five
[Search Analytics reads](https://developers.google.com/webmaster-tools/v1/searchanalytics/query)
cover final daily totals and two pairs of page and country tables. There
are no retries. Each page request groups by public URL and date within
one 28-day period. The reader combines the rows in memory for the weekly
and monthly tables, with a maximum of 5,000 page rows per request. It
keeps only period aggregates. It never requests search terms. The adapter
checks the exact URL list both before sending the filter and after receipt.
The most recent available date determines the windows. The optional
`weekly-inspect` mode requires a separate budget of ten additional
[index inspections](https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect).
It records verdicts, crawl dates and whether Google's canonical matched.
It makes no live page tests or submissions. The timer never requests this mode.

Only a completed report replaces `reports/weekly.json` via `save_weekly`.
The private bundle contains both `data` and `markdown`. Check its dates and
the service result before using it. Failure leaves the previous bundle in
place. After changing the reader, run offline fixtures and verify a manual
report before scheduling it. No email, tracking or indexing submissions
are involved. Stop future runs with `systemctl disable --now utilibre-search-console.timer`.

## Search Console indexing alerts — 14 October 2026

This is repository implementation plus an explicitly authorized bounded public
read-only recheck, not a production change or a claim that Google has recrawled
the site. Keep indexing eligibility separate from actual indexing.
The owner supplied the following report examples:

| Reported example | Intended treatment / current evidence |
| --- | --- |
| `http://utilibre.org/`, `http://www.utilibre.org/`, `https://www.utilibre.org/`, `https://utilibre.org/`, `https://utilibre.org/en/`: 403, last crawled 8–9 October | All five returned 200 or 308 in the 14 October recheck below, not 403. The report dates precede the documented 10 October Cloudflare managed AI-search block investigation. This does not establish current access from Google's infrastructure. HTTPS www currently serves a duplicate with the correct non-www canonical, rather than redirecting; a hostname redirect is a possible improvement, not a current access failure. The separate edge's effective configuration remains uninspected. |
| Search service: excluded by noindex | Intentional: `config/searxng/settings.yml` sets `X-Robots-Tag: noindex, nofollow`. Search result URLs are not public editorial landing pages. Keep the portal's search-tool description discoverable; do not index visitors' queries. |
| `https://utilibre.org/es`: crawled, currently not indexed | This is the noncanonical alias of `/es/`; the portal's existing redirect returns 308 to `/es/`. The canonical language homepage, not both spellings, is the intended indexing target. The redirect assertion now explicitly covers Spanish. A report of a crawled alias does not establish a problem with the canonical page. |
| `https://status.utilibre.org/`: crawled, currently not indexed | Operational status is not a priority search landing page. The portal's `/en/status` and `/es/estado` deliberately have noindex and stay out of the sitemap. The separate Kuma root redirects to `/status/utilibre`; that destination returned 200 without noindex in its response header or initial HTML. Do not confuse its indexing status with portal policy or change it just to remove a Search Console notice. |
| Indexed, though blocked by robots.txt | Exact example URL is still needed. A URL can be indexed from links without being crawled. For a public noindex page, allow crawling of that page so the directive can be read; do not remove account protection or blanket-unblock user-content paths. |

Current safe implementation extends `portal/scripts/check-seo.mjs`, rather than
changing the site's indexing policy. It now checks Googlebot and Bingbot groups
for every reviewed sitemap path, including the sitemap itself, and detects
case-insensitive `noindex`, `none`, and restrictive bot-specific metadata. The
previous wildcard-root-only check could miss a named-agent or deeper guide-path
block. Named training-crawler restrictions remain independent. This is a bounded
ASCII portal-rule checker, not a complete robots library: encoded/non-ASCII rules
stop the audit for review rather than silently claiming coverage.

`npm --prefix portal run test:seo-policy` runs the 26 focused SEO/notification
tests without network requests or submissions. It is included in the existing
`npm test`/portal CI path. These tests cover all maintained canonical portal
paths and representative intentional noindex pages against source robots rules;
internal API/build exclusions remain intact. Targeted lint and whitespace checks
pass. The first server-backed attempt was blocked by the sandbox's loopback
restriction (`listen EPERM`), and six initial public attempts failed local DNS
resolution (`EAI_AGAIN`). After the environment changed and the owner authorized
the bounded public recheck, all eight server-backed SEO cases passed at 09:03 UTC
in a scrubbed environment against an isolated loopback server, including the
new `/es` redirect assertion. Those local checks do not establish edge behavior.

### Authorized public recheck — 14 October, 09:03:21–09:03:55 UTC

Exactly **12 GET requests** were made to the URLs below. Redirects were not
automatically followed; the status destination used the twelfth request. Each
response was bounded to 1 MiB and 12 seconds. The request identified itself as
`Utilibre-indexing-readonly-check/1.0`, not Googlebot. No query, account, cookie,
visitor content, unrelated resource, notification or indexing submission was sent.

| Requested URL | Observed response |
| --- | --- |
| `http://utilibre.org/` | 308 → `https://utilibre.org/` |
| `http://www.utilibre.org/` | 308 → `https://www.utilibre.org/` |
| `https://www.utilibre.org/` | 200; `index,follow`; canonical `https://utilibre.org/en/` |
| `https://utilibre.org/` | 200; `index,follow`; canonical `https://utilibre.org/en/` |
| `https://utilibre.org/en/` | 200; `index,follow`; self-canonical |
| `https://utilibre.org/es` | 308 → `/es/` |
| `https://utilibre.org/es/` | 200; `index,follow`; self-canonical |
| `https://utilibre.org/robots.txt` | 200, text/plain; advertises the canonical sitemap. Effective rules permit Googlebot/Bingbot on `/`, `/en/`, `/es/` and `/sitemap.xml`. Named training/agent restrictions remain present and untouched. |
| `https://utilibre.org/sitemap.xml` | 200, application/xml; 196 canonical URLs, including `/en/` and `/es/`, excluding `/es` and application subdomains |
| `https://status.utilibre.org/` | 302 → `/status/utilibre` |
| `https://status.utilibre.org/status/utilibre` | 200; no noindex in response header or initial HTML |
| `https://search.utilibre.org/` | 200; `X-Robots-Tag: noindex, nofollow`, intentional; HTML also declares `noarchive` |

The five historical 403s were not reproduced from this VM. This is not proof of
Googlebot access, a full live sitemap audit, a new indexing result or a guarantee
that a later request cannot be challenged. HTTPS www's canonical signal already
points to non-www; any redirect improvement must be reviewed against the
existing edge block and separately authorized before activation. No running
configuration, crawler preference, cache, service or access control was changed.

To close the report: obtain the exact robots-blocked example and its last-crawl
date, then inspect the affected public canonical URLs with Search Console's live
test and compare with the stored crawl. The bounded ordinary public checks above
are complete. If Google's live test still returns 403, identify the
current denying rule before preparing a narrowly scoped change; never exempt
private accounts or content. If HTTP/www aliases lack canonical redirects,
prepare them in the existing edge configuration, avoiding duplicate host blocks.
Validate a confirmed fix only after its separately authorized deployment. A
successful ordinary GET or spoofed bot name does not prove Googlebot access.

Primary guidance rechecked 14 October 2026:
[Search Console indexing reasons](https://support.google.com/webmasters/answer/7440203?hl=en),
[noindex requires crawler access](https://developers.google.com/search/docs/crawling-indexing/block-indexing),
[robots group and path matching](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec).
Do not relax privacy controls just to reduce a report's excluded-page count.

## Task-first catalogue and practical guides — 7 October 2026

### Baseline, scope and coverage

The historical snapshot's 54 default task cards is not a count of independent
applications. The inspected repository has 57 catalogue records including
shortcuts, status and withdrawn entries. “Open” was the action-column heading,
not a broken filter. The important friction was an almost entirely featured
inventory, unclear newcomer access, and too few completed task instructions.
This release changes the portal, not service configuration, registrations,
retention, accounts, DNS/Caddy, user data or donor privileges.

| Priority / requirement | Implemented evidence and files | Validation / limit |
| --- | --- | --- |
| P1 Newcomer access vs availability | `catalog/guidance.ts`, `discovery.ts`, `catalog-ledger.ts`: anonymous, approved, existing-only, password/client and pilot distinctions; Rallly guest votes vs approved organizers | Role/filter unit and browser checks. FreshRSS gets no invitation CTA. FMD stays pilot; no device command sent. Mumble's shared password is not exposed. |
| P1 Find a usable task | Five purposes; eight checked starters; public/accounts/pilots/all views; meaningful actions, synonyms, accent folding, legacy category aliases | Real configuration preview: 8 starter, 44 immediate, 7 account, 5 pilot/unavailable, 55 all task cards. Views overlap where appropriate; counts come from selection, not constants. Status stays global, excluded from productivity totals. |
| P1 Specific privacy | Catalogue facts reused by `privacyAnswers`, card help, transparency and guides; encryption, recipients, storage, network metadata and verification distinguished | Focused deployed configuration and synthetic checks below. Exact edge/provider log retention and backup deletion remain unverified, explicitly not promised. |
| P1 Complete workflows | `pages/practical-guide-data.ts`, `practical-guides.ts`, routes and examples | Six complete EN/ES guides, 12 pages plus two index pages; all download/action/language routes exercised. No fabricated screenshots. |
| P2 Language/accessibility | Existing shell/i18n/CSS; native upstream language links; print stylesheet; guide links from cards | Desktop and mobile Chromium, keyboard/focus, 375–390px, 200% text-size reflow and print checks. Long Spanish headings now wrap. Physical devices not tested. |
| P2 Useful discovery/SEO | SSR guide content, distinct titles/descriptions, canonical and reciprocal hreflang, 34-route sitemap | Unit checks plus separate production audit at release. Existing PDF/QR and service URLs retained; filtered pages remain excluded from indexing. No search outcome claim. |
| P2 Support/trust | Existing support and transparency pages; approved contact/source channels for broken tools, corrections, translation and sharing | Donations remain optional and confer no access/limit/priority benefit. Financial figures and surplus policy were not available and were not invented. |
| P3 Light operation and expansion | Existing static assets/templates; no framework/platform dependency; candidate assessment in `toolbox-review.md` | No new service activated. Proposed Markmap/Super Productivity need owner approval and specified security/workflow gates. |

The eight starters are BentoPDF, VERT, OmniTools image compression, PairDrop,
QR Tools, Pollaris, draw.io and Excalidraw. This is a readiness/usefulness
selection, not a popularity ranking. All six distinct OmniTools task shortcuts
remain. Account, unavailable and pilot entries were not deleted or hidden from
their explicit views. LibreMDB, BreezeWiki and Rimgo are not asserted to work
because other instances exist. Existing status observations are not an uptime
history or a substitute for a task test.

### Finished guides and practice files

Guide indexes: `/en/guides` and `/es/guias`. Each guide includes prerequisites,
real app links, ordered interface instructions, a fictional example, a success
check, troubleshooting, task-specific privacy and next steps.

| Task | English route | Spanish route | Fixture |
| --- | --- | --- | --- |
| Scanned document → useful text/share | `/en/guides/scanned-documents` | `/es/guias/documentos-escaneados` | `scan-en.pdf`, `scan-es.pdf`: raster-only fictional notices |
| Prepare an image | `/en/guides/prepare-image` | `/es/guias/preparar-imagen` | `fictional-image.jpg`: 1200×800 generated graphic, hypothetical size target |
| Cover private details | `/en/guides/private-photo` | `/es/guias/foto-privada` | Same fictional graphic; synthetic EXIF Artist and obvious fake details |
| Organize a meeting | `/en/guides/meeting-poll` | `/es/guias/encuesta-reunion` | Fictional May 2030 options, explicit Guatemala UTC−06; readers replace dates |
| CSV → chart | `/en/guides/csv-chart` | `/es/guias/csv-grafica` | `study-en.csv`, `study-es.csv`: 12/8/6 fictional hours, three UTF-8 rows |
| Phone → computer file transfer | `/en/guides/file-transfer` | `/es/guias/transferir-archivo` | `transfer-example.txt`: harmless bilingual text |

Fixtures are served under `/examples/`, about 220 KiB total; no personal data
or licensed third-party image. The authoring recipe is
`portal/scripts/build-practice-examples.mjs`, not a production/request-time
dependency. The image embeds its programmatic origin; it is not a screenshot.
Existing PDF merge fixtures remain generated by the existing build script.

### Functional and privacy evidence

Checked 7 October 2026 on this Linux host, Chromium desktop over public HTTPS,
with small synthetic inputs. Configuration evidence is local deployed manifests
and the source/version inventory, not merely the reference documentation.

| Flow / version source | Observed result |
| --- | --- |
| BentoPDF 2.8.8; `check-pdf-tools.mjs` | Two-page merge reopened/read; raster-only English and Spanish notices produce searchable PDFs with extracted text. English OCR lost the accent in María; the guide explicitly requires checking/correcting names and accents. Spanish fixture was useful. No content upload observed; jsDelivr/rawcdn.githack component requests disclosed. |
| miniPaint `a79733e`; `check-practice-guides.mjs` | 1200×800 JPEG → 600×400 PNG, reopened; 89,248 B output. Image/Resize control, not canvas-size control. |
| RAWGraphs `b7b2909`; same script | Both exact guide CSVs parse; three bars preserve 12/8/6 values; SVG exports 4,042 B EN / 4,045 B ES. No row truncation or invented row cap. |
| Image Scrubber pinned creative-tool build; same script | Opaque painted pixel `[0,0,0,255]`, flattened PNG 173,268 B; original EXIF Artist absent. No claim that every metadata class or visible identifying detail is automatically removed. |
| Pollaris; `deployment/community/check-pollaris.mjs` | Fictional poll created, second isolated guest voted, CSV retrieved, administration protected; test poll deleted and returned 404. Guest voting is not account access to Rallly. |
| PairDrop 1.11.2; `check-pairdrop.mjs` | Isolated sender/receiver contexts discovered peers, accepted transfer and downloaded exact bytes. Same test host/network only; not a physical phone or different NAT. Utilibre signaling, Cloudflare STUN; no TURN and `WS_FALLBACK=false`. |
| QR Tools; `check-qr-offline.mjs` | Desktop/mobile-emulated creation, decoded PNG/SVG/PDF, simulated camera and offline checks passed. Not a physical camera test. Mini QR remains an explained alternative. |
| OmniTools deployed task build; `check-omni-tasks.mjs` | Image editor exported 800×600 PNG 30,096 B; compression output 4,478 B. CDN component use observed for compression, no application upload. Other task/version checks remain in toolbox review. |
| VERT; bounded browser check | JPEG conversion completed via its Convert tab; downloaded ZIP contained the named PNG. ZIP structure/name checked; no claim covering remote video (disabled) or every format. |
| draw.io; bounded browser check | Shape → File/Export as/SVG → Export/OK produced 2,861 B SVG containing the shape. |
| Excalidraw; `APP=whiteboard check-creative-tools.mjs` | Rectangle → PNG and SVG; Spanish UI; no application upload/external request observed. |
| PrivateBin 2.0.6 | Ciphertext-only POST, complete-link read in separate browser context; server confirmed a subsequent read unavailable with burn-after-reading enabled. Tested 5-minute expiry choice; configured options 5m/10m/1h/1d/1w, optional password and burn. Expiry is not instant erasure from storage/backups. |
| Yopass 14.10.0 | Ciphertext-only POST, native Reveal action yielded exact synthetic text; another retrieval blocked. Config forces one retrieval or one hour, whichever comes first; uploads disabled, memory-only Valkey cache. Recipients can retain copies. |
| ntfy 2.28.0 | Anonymous publish and independent anonymous cached read on a random synthetic topic passed. Anonymous read/write, one-hour RAM cache, 4 KiB messages, no attachments/mail/phone/WebPush/iOS relay. Topic names are not asserted to be publicly indexed. |
| TransLite `gospodin/translite` `7b4b8e5-p1` | Inspected provider adapter/config: submitted text goes through Utilibre to Google/DeepL/Yandex/DDG selection. 2,000-character POST limit, no shared translation cache; short in-memory session. Provider retention unknown. Not confused with a different TransLite project. |
| BiblioReads deployed source/config | Outgoing searches use Goodreads/Amazon-hosted services via Utilibre; saved library and exports are local browser data. Clearing browser storage can lose it; no account/recovery promise. |

Primary references checked: [PrivateBin](https://privatebin.info/),
[Yopass](https://github.com/jhaals/yopass),
[PairDrop hosting](https://github.com/schlagmichdoch/PairDrop/blob/v1.11.2/docs/host-your-own.md),
[PairDrop FAQ](https://github.com/schlagmichdoch/PairDrop/blob/v1.11.2/docs/faq.md),
[ntfy access control](https://docs.ntfy.sh/config/#access-control).
Candidate exact revisions, primary source links and dated decisions are in
[the toolbox assessment](toolbox-review.md#next-batch-assessment--7-october-2026-not-activated).

The no-advertising/no-behavioral-tracking mission is preserved. Portal scripts
and fonts are first-party; no analytics or new telemetry added. Existing tool
adaptations remove known upstream analytics. Targeted network checks saw no
behavioral tracker; they do not certify every optional upstream interaction.
CDN/model downloads, Cloudflare security requests and STUN metadata are not
silently conflated with uploading a user's document. Browser storage is not a
backup. Account service save/restore and real-device FMD testing were not
performed or claimed by this release.

### Validation, operation and remaining dependencies

Local release gates: typecheck, lint, production client/SSR build, 77 unit
tests, 64 desktop/mobile browser tests, FOSS policy (57 records/32 retired
routes), SearXNG pagination/log-redaction checks. The new browser suite visits
all twelve guide pages, fixtures, language switches, account/pilot filters,
empty counts, bookmarks, 200% text-size and print. Independent Impeccable finish
review: **ship** at the supplied source/screenshot scope; no material fixes.
Existing design retained; this is not a new visual identity.

Representative guide simulation: 390×844 viewport, 1.6 Mbps / 150 ms artificial
latency, local preview: CSV guide action available in 2,391 ms. This is a single
laboratory navigation, not field LCP/INP, real-phone evidence or a capacity test.
Client build approximately 265.7 kB JS / 87.5 kB gzip and 26.1 kB CSS / 5.9 kB
gzip, plus selected self-hosted fonts. Guides do not preload hosted applications,
OCR models, codecs or sample images. Source/version/update ownership remains in
the catalogue FOSS metadata, existing pinned manifests and `docs/updates.md`;
no second service registry or continuous testing platform was added.

Exact external dependencies: an authorized Android test device for FMD; real
phone and restrictive-network PairDrop checks; authorized accounts for recovery
testing; owner-provided financial records/surplus policy if figures are ever
published. Exact edge/provider retention is unavailable. PDF nonworker assets
still show duplicate edge COEP values, while the checked worker paths and OCR
flow pass; consolidate that separate-VM header configuration when the owner
next edits Caddy. No new Caddy block is required for these portal pages.
Search indexing, traffic, citations and field performance remain unmeasured.

Release procedure: retain the current portal image and private environment,
commit/push reviewed files only, publish the Git-indexed integration source,
point `SOURCE_CODE_URL` to that immutable commit, then run
`docker compose build portal && docker compose up -d --no-deps portal`.
Audit production separately with `npm --prefix portal run test:seo`, verify
guide downloads and real EN/ES navigation; notify IndexNow once for meaningful
changed canonical pages only. Release evidence and exact rollback references
are recorded below after deployment. No database migration is involved.

### Production checkpoint — 7 October 2026, 18:24 UTC

Implementation commit **`728586151f4eee70910c2294a4be6b1f920bd30f`** is pushed
to GitHub and deployed using the established portal-only Compose process.
The portal container is healthy. No upstream service/container or Caddy
configuration was changed. The 21 configuration tests also pass.

- All **34** public canonical pages pass the live SEO audit, including unique
  metadata, initial HTML, canonical/hreflang, robots/sitemap and strict portal
  CSP. The twelve practical guides and six unique practice files return 200;
  an invented guide path returns 404. All five live view counts match the
  table above. FMD remains pilot, status is outside productivity counts.
- Production desktop home, EN→ES OCR-guide navigation, the actual Spanish
  `/es/ocr-pdf.html` tool link, and mobile CSV-guide→RAWGraphs input pass without
  observed portal exceptions or overflow. Desktop and mobile captures are
  retained locally at `.impeccable/review/release/`. The guide-page navigation
  was also exercised with simulated 1.6 Mbps / 150 ms latency; it used a warm
  browser cache, so it is not a cold-load or application-throughput benchmark.
- A single **24-page IndexNow** notification returned **202** after the live
  audit. This is a notification receipt, not indexing, rankings or traffic.
- Public source disclosure points to the immutable implementation commit.
  The published integration archive contains 442 Git-indexed source files;
  its public HTTPS download matches the local SHA-256
  `3c531c09c09b3d70471dadf5844e4eb0378d1a974975590f7a982947bd841415`.
  Source archive updates use `node scripts/publish-integration-source.mjs`.

Production image:
`sha256:3a583d091fe674da7f5a4b1678bbf48204ae20b5ab1b8874a39da31c095b9964`.
Rollback image: `public-utility-portal:pre-catalog-guides-20261007`
(`sha256:9ca4681725cabe2b93c963a47685c0b1bc74c4d19e2bc5d8016627c430011e9b`).
Private environment snapshot:
`/opt/utilibre/catalog-guides-rollback-20261007/portal.env` (directory 0700,
file 0600). Previous integration archive:
`/opt/utilibre/source-update-CbQaje/previous-utilibre-integration.tar.gz`.
These are local rollback artifacts, not offsite backups or a tested data restore.

If rollback is needed, from the repository use the retained image without
rebuilding or recreating other services:

```sh
PORTAL_IMAGE=public-utility-portal:pre-catalog-guides-20261007 \
SOURCE_CODE_URL=https://github.com/mycelibre/utilibre/tree/1b1bfd13cc56e58b9344efcc038caf08f62e66d1 \
docker compose up -d --no-deps --no-build portal
```

Then persist only the reviewed image/source settings in `.env`, preserving
unrelated later changes, and repeat the portal health/HTML checks. Do not
blindly restore the entire environment or delete service data. Keep published
source available; archive rollback is unnecessary unless a specific source
publication defect is identified. Optional new-tool decisions remain reviewable
only: Markmap/Super Productivity preferred; BeepBox and teleprompter deferred;
stock Typings rejected for trackers until a cleaned, tested fork is approved.

Style-hook follow-up: replaced the guide-index `1.3rem` one-off with the
documented `--type-title` step and print `#111` with the documented light ink
palette. Print descendants now retain readable ink/secondary ink even when
the visitor selected dark mode. Four focused desktop/mobile guide tests and
the production build pass. No detector exceptions or design-system changes
were introduced. The previous guide release is retained as
`public-utility-portal:pre-guide-style-fix-20261007` for a portal-only rollback.
Follow-up deployed from `4da1b1a` and verified over public HTTPS: 24px guide
index titles, 390px reflow, charcoal print text and a white print canvas from
dark mode. Source disclosure points to that commit; no IndexNow resubmission
was made for these cosmetic changes. Prior source archive is retained in
`/opt/utilibre/source-update-znE4Fo/`.

## Creative-tool release — 7 October 2026

Production checkpoint, 16:36 UTC: implementation `1b1bfd1` is on GitHub and
deployed. Both live languages expose the four correct launch destinations;
Excalidraw uses `?lng=en|es`, SVGEdit `?lang=en|es`. Desktop 1440px and mobile
390px render without observed overflow or application exceptions. All 20
canonical portal routes pass `npm --prefix portal run test:seo`. Each new
tool has one description/canonical/OG URL, a root sitemap, real 404/405
responses, and reachable noindex source archives. All four functional checks
and portal/Kuma health checks pass. One scoped eight-page IndexNow notice
returned 202: this is acceptance for validation, not indexing or ranking proof.

Rollback: `public-utility-portal:pre-creative-tools-20261007` and the private
environment snapshot `/opt/utilibre/creative-tools-rollback-20261007/portal.env`.
Restore only affected keys/image, preserving other operator changes. The
previous integration archive is retained under `/opt/utilibre/source-update-C0Jpvz/`.
These are local rollback artifacts, not offsite backups. New tool containers
have no server-side documents or database migrations. Source stays available.

Four distinct tasks extend the existing bilingual task catalog: sketching with
Excalidraw, editing SVG vectors, CyberChef transformations and covering details
in photos. This is useful tool inventory, not four thin keyword landing pages.
The existing EN/ES home, software, privacy and transparency pages derive their
content/links from reviewed catalog records. Spanish uses voseo; native Spanish
links are selected only for Excalidraw and SVGEdit. English-only interfaces and
desktop-oriented workflows are disclosed before launch.

Each new public tool root has its own canonical, description, robots file and
one-URL sitemap with substantive 7 October modification date. No user files,
recipe fragments, search parameters or private results enter sitemaps. Existing
portal canonical URLs and the 20-page sitemap are preserved. Source/attribution,
privacy limits and monitoring accompany the tools. Completion is tested with
synthetic browser inputs, not inferred from launch clicks or a 200 response.

There are no new tracking scripts/events, fabricated demand figures, indexing
claims or ranking/traffic forecasts. Search-account/field-performance data remain
unavailable. Meaningful portal updates may receive one scoped IndexNow notice
after deployment; receipt is not indexing. Keep the existing 30/60/90-day plan.

Research and implementation baseline: 7 October 2026. This is the operator
handoff for making existing tools easier to find and use, not a forecast of
rankings or donations. The initial focus is two useful bilingual task guides,
tested examples, safe discovery, and one manageable feedback channel. The
technical deployment details remain in [expanded operations](expanded-operations.md).

## Scope and success

### October 7 browser tool release

The four new hosted applications are ZIP Manager, RAWGraphs, AudioMass and
miniPaint. Six direct OmniTools task links improve discovery without adding
six deployments or thin landing pages. The catalog remains server-rendered in
English and Spanish; each task has a specific name, description, processing
label, parent-service gate and direct localized launch link where supported.
RAWGraphs/AudioMass remain English-only; some native Spanish labels in the
other upstream applications are incomplete. No new traffic or ranking claim
is implied by adding tools.

| Visitor need | Destination and useful action | Evidence and measurement |
| --- | --- | --- |
| Open/create a ZIP | Bilingual catalog → `zip.utilibre.org`; extract or download archive | Exact-byte create/extract fixture; real usage unmeasured |
| Chart CSV/spreadsheet data | Catalog → `charts.utilibre.org`; map columns and export SVG | Two-row CSV-to-bar-chart download fixture; larger-screen guidance |
| Edit a recording | Catalog → `audio.utilibre.org`; select/edit and export audio | Three-second input to one-second WAV fixture; multitrack labeled beta |
| Edit images with layers | Catalog → `paint.utilibre.org`; edit and export PNG/project | PNG input/output fixture; native language setting |
| Backgrounds, compression, annotations, clips, CSV and duplicate lines | Specific searchable catalog entries → existing OmniTools routes | Six synthetic output checks; not six new keyword pages or claimed search volumes |

Home descriptions now reflect images, audio, charts and ZIP files. Existing
canonical/hreflang rules and filtered-page noindex remain unchanged. The portal
sitemap still contains **20 meaningful canonical pages**; each new application
has its own root-only sitemap, robots declaration, one canonical and matching
Open Graph URL. Source downloads are crawlable with `X-Robots-Tag: noindex`;
missing application paths return real 404s. Public tool homepages do not expose
uploaded/result URLs because these four applications process files locally.

No analytics dependency or completion beacon was added. Success remains a
verified useful result; synthetic tests are not visitor conversions. Search
Console/Bing access and outcome reports remain unavailable. The operator can
add the four application sitemaps to an existing verified domain property;
no separate guessed verification credential has been installed. Existing
distribution drafts can demonstrate a ZIP round trip or chart export, but
no new promotional posts or bulk directory submissions are authorized here.

Maintenance evidence and repeatable checks are in
[the toolbox review](toolbox-review.md#browser-tools-added-on-october-7).
The existing 30/60/90-day plan remains: review observed queries and feedback
before expanding pages, rather than manufacturing pages for every task.

#### Browser release production checkpoint — 7 October, 15:19 UTC

- Application changes `84f7c1c` and the bounded health-check follow-up
  `0931b2b` are published to GitHub. Production source disclosure points to
  `0931b2b9026f574328a90c42b30b22b649a172d3`. Git transport initially returned
  HTTP 500; the first commit was published through GitHub's Git-data API with
  exact tree/commit hashes checked and a non-forced fast-forward. The follow-up
  used an ordinary push. No repository history was replaced.
- Public initial HTML and rendered EN desktop (1440px)/ES mobile (390px)
  contain all ten additions and 50 catalog rows, with native-language launch
  parameters, no observed horizontal overflow or application exceptions.
  Each upstream appears once in the software inventory; Whisper stays hidden.
  The interface review kept the existing visual system and checked task-first
  copy, privacy badges and language-aware links; its disposition was SHIP.
- All 20 portal sitemap routes pass the live SEO audit. The four application
  roots return 200, one canonical and one Open Graph URL, correct root sitemaps,
  source-index noindex headers and real missing-page 404s. Seven source/package
  archive downloads return 200. Portal and all four new containers are healthy;
  both portal status and the public Kuma page include the new applications.
- One IndexNow request for the eight meaningfully changed EN/ES home, software,
  privacy and transparency pages returned **202** after a dry run and the live
  audit. This is a notification receipt, not indexing evidence. Do not resubmit
  unchanged pages; application subdomains were not included under the portal key.
- Validation: build, lint, typecheck, 74 unit tests, 60 desktop/mobile browser
  tests, 21 configuration tests, four new application output checks and six
  OmniTools output checks pass. Scope: small synthetic inputs on Chromium/Linux;
  not a large-file, physical-phone, cross-browser or concurrency certification.
  Browser assets are 199.62 kB JS (64.50 kB gzip); CSS is unchanged at 24.53 kB
  (5.58 kB gzip). No visitor telemetry or new analytics script was added.
- Production image ID:
  `sha256:51fac00a36a6af8a017937db38a2c3e3cda262cd1a2187674b843dfd01ffd485`.
  Rollback image is `public-utility-portal:pre-browser-tools-20261007`; private
  environment snapshot is `/opt/utilibre/browser-tools-rollback-20261007/portal.env`.
  Previous source archive is preserved at
  `/opt/utilibre/source-update-cn3a8u/previous-utilibre-integration.tar.gz`.
  Restore only the affected deployment/image and reviewed environment values;
  do not overwrite unrelated settings or delete user data. These local rollback
  artifacts are not offsite backups.

Remaining external dependencies are unchanged: search-account access, observed
indexing/search reports and authorized new community posts. Operator submission
of the four tool sitemaps is prepared, not claimed complete. Rankings, traffic,
AI citations, real task completions and field Core Web Vitals are unmeasured.
The manual upstream check also found newer FreshRSS/RSSHub revisions; those
separate upgrades were not bundled into this browser-tool release.

Production is `https://utilibre.org`; repository is
`https://github.com/mycelibre/utilibre`, working directory
`/home/ubuntu/freetools`. The project independently hosts free software tools,
with voluntary Liberapay donations and no donor privileges. The portal uses
TypeScript, Vite and a small Node server in Docker; HTTPS/Caddy runs on a separate
VM behind Cloudflare. Existing publication authority covers the portal and
repository; new community posts below are drafts, not authorized submissions.

Audience assumption: ordinary Spanish- and English-speaking people completing
document and QR tasks. Guatemalan voseo is established; geographic demand is
unknown, not assumed to be US-centric or limited to Guatemala. No advertising
budget or additional staffing was supplied. Use existing infrastructure, no new
paid service, no extra application stack, and a proposed weekly operator review.

Primary success is **a useful downloaded result that the person verifies**:
a correctly ordered merged PDF, a searchable OCR document checked against its
original, or a downloaded QR that decodes to the intended content. Opening a tool
is not completion. Secondary outcomes are useful feedback, repeat use when the
task recurs, and optional support. Real visitor completions and repeat use are
currently unmeasured; synthetic checks are quality gates, not conversions.

The strongest available evidence is working software, reviewable integration
source, synthetic workflow tests, bilingual instructions and explicit data-flow
limits. These support a practical guide; they do not prove superior privacy,
performance or reliability over every alternative.

### First implementation acceptance criteria

- Preserve existing URLs, privacy commitments, voseo, design and account gates.
  Whisper remains hidden by the operator's choice.
- Publish two substantive guides in both languages, with localized tool links,
  original practice material, upstream credit, limitations and result checks.
- Make all four pages accessible in initial HTML and without JavaScript, with
  unique metadata, reciprocal hreflang, correct canonicals and sitemap entries.
- Keep practice PDFs out of indexing. No account, result, search/filter or
  private-content URLs enter the sitemap or IndexNow notifications.
- Validate actual PDF/QR tasks with synthetic data and check mobile, keyboard,
  downloads, deep links, missing pages and no unexpected portal connections.
- Deliver an offline aggregate reporting tool, researched distribution drafts
  and exact account dependencies without installing behavioral tracking.

## Baseline and prioritized audit

The inherited SEO release was already live: all 16 sitemap routes passed a
fresh public HTTP/initial-HTML audit on October 7. It supplies SSR, absolute
canonicals, language alternatives, WebSite/WebPage markup, real 404s and a public
IndexNow proof. The previous notification returned 202, which means key
validation pending, **not indexed**. The catalog displayed 40 records; this is
inventory, not usage or proof of every tool's current functionality.

Search Console/Bing account access, indexing reports, impressions, clicks,
referrals, visits, completions, donations attributable to traffic, repeat usage
and field Web Vitals are **unavailable**, not zero. Existing capacity reports
describe synthetic requests, not concurrent real users or search demand.

| Priority and issue | Evidence and affected surface | Consequence and fix | Effort and confidence | Validation |
| --- | --- | --- | --- | --- |
| P0 PDF worker cache | Normal public merger failed; cached `pdf.worker-C317IdDw.js` had conflicting COEP headers, unlike backend | Cannot complete primary task; purge exact stale worker, retain security policy | Small; high causal confidence | Fresh normal browser merge and OCR; no cache bypass |
| P1 No task destinations | Home catalog plus policy pages; no standalone PDF/QR instructions | Hard to understand task differences or link directly to useful help; add four localized guide URLs | Medium; high usefulness confidence, demand scale unknown | SSR, output checks, navigation and language tests |
| P1 Missing search ownership/data | No authenticated Search Console/Bing access in this session | Cannot diagnose observed indexing or queries; operator verifies properties and supplies reports | Small owner step; high | Account inspection and dated exports, not DNS guessing |
| P1 Blanket ongoing IndexNow selection | Old helper submitted every sitemap URL | Unnecessary unchanged notifications; require explicit changed/removed canonical URLs | Small; high | Mocked safety tests and one scoped live receipt |
| P2 Privacy limits on measurement | No behavioral analytics is an established decision | Cannot count real task completion automatically; retain privacy, validate offline aggregates and separate synthetic outcomes | Small; high | Null/zero/provenance, weighted CTR and raw-field rejection tests |
| P2 Distribution and demand unknown | No supplied audience/traffic evidence | Technical eligibility alone will not bring users; one disclosed, rules-compliant feedback discussion | Ongoing; hypothesis | Relevant feedback and observed search changes, not link counts |

The present constraints coexist: a real task blocker, weak task-specific
explanation, unproven demand/differentiation, and insufficient distribution/data.
More generic catalog pages would not establish demand. No broad service
redeployment or claim that all hosted tools work is part of this release.

Coverage: audit every canonical portal route (16 before, 20 after), all four new
guide routes, representative filtered/unknown/private routes, and actual PDF/QR
flows. Existing regression tests cover bilingual catalog, account gates and
hidden services. No recursive subdomain crawl, authenticated-document indexing
test, physical phone camera, printer or complete matrix of PDF formats is claimed.

## Intent and page map

Searches and result pages were inspected on October 7 in English and Spanish,
without a controlled country/device SERP or paid keyword database. Result
presence supports recognizable intent, not search volume, rank difficulty or
forecast. No Trends/Keyword Planner estimate is used.

| Need and audience | Representative query family and result format | Destination and next action | Real advantage and remaining uncertainty |
| --- | --- | --- | --- |
| Combine documents; students/office users | merge PDF without uploading; unir PDF sin subir archivos. Direct tools with short instructions | `/en/pdf-tools`, `/es/herramientas-pdf`, section `#merge`; merge then check two-page A/B result | Localized launch and reproducible synthetic practice PDFs; ordinary devices/large files need further evidence |
| Make scans searchable; document users | OCR PDF Spanish English; extraer texto de PDF escaneado. Tool plus language/output explanation | Same PDF page, `#ocr`; select document language, recognize, download and check text | Explains merge versus OCR, selectable text, CDN downloads and review limits; no handwriting accuracy guarantee |
| Link/Wi-Fi QR; households, clubs and venues | WiFi QR code no signup; crear código QR WiFi sin registro. Generator plus examples | `/en/qr-codes`, `/es/codigos-qr`; choose app, download and test | Two real apps, tool-specific steps, password disclosure, static-code versus destination lifetime; physical print/camera testing remains user-specific |
| File conversion; broad everyday users | convert files in browser; convertir archivos en navegador. Format-specific tools | Existing VERT catalog entry; defer separate page | Browser conversion exists but remote video is disabled; validate specific input/output pairs before publishing a broad claim |

PDF merge and OCR are distinct operations, presented as clearly separated
sections in one initial chooser, not canonicalized together from competing
pages. Split them later only if observed tasks/queries and sufficient distinct
content justify it. Do not create a page for each synonym or every catalog item.

Representative competing pages inspected:

- [UnboundPDF merger](https://unboundpdf.com/tools/merge-pdf/) and
  [Reflect unir PDF](https://reflect.com.ar/herramientas/unir-pdf/) already stress
  browser-local/no-account use. Reflect explains order and recovery. Those
  slogans alone are not a distinctive proposition.
- [OléPDF OCR](https://olepdf.com/ocr-pdf/) and
  [PDFlora OCR in Spanish](https://florapdf.com/es/ocr-pdf) explain searchable
  output, scans versus selectable text and limits. Their features/guarantees
  are not evidence of BentoPDF's capabilities.
- [ToolyLab QR](https://toolylab.com/es/qr-generator) and
  [Qraftt Wi-Fi QR](https://www.qraftt.com/wifi-qr-code-generator) address specific
  use cases. Utilibre adds its own verified deployment notes and bilingual help,
  not a claim that these competitors lack privacy or useful features.

Each guide has one H1, distinct title/description, direct launches before the
detailed instructions, incoming homepage links, related-guide links, catalog
return, privacy/about references and upstream source credit. Text and links
render without interaction. Examples are explicitly synthetic. The existing
Field Ledger components, local fonts and light/dark styles are retained.

Maintenance owner: Utilibre operator. Recheck guide steps and data flows after
upstream/configuration changes and monthly while actively promoting them.
Change the visible review date only after substantive review. Generated example
PDFs are deterministic, reproducible from source and contain no personal data;
their responses carry noindex. They are practice resources, not SEO landing pages.

## Technical and publication decisions

The portal now has 20 canonical sitemap pages when support is configured. No
lastmod is invented. Essential assets remain crawlable; search/filter URLs have
noindex while private content remains protected by real access controls. The
default public crawler policy is preserved, including existing training/search
preferences; this task does not silently change publisher consent.
OAI-SearchBot and GPTBot currently inherit the wildcard public crawl policy;
there is no explicit GPTBot training opt-out. Search inclusion and training
preference are separate owner choices. Genuine bot access through the CDN has
not been established merely by using a bot-like request header.

Structured data remains accurate WebSite/WebPage metadata. No fabricated
SoftwareApplication ratings, FAQ/HowTo rich-result promises, hidden AI prompts,
llms.txt ranking claims or manufactured citations are added. A logo social card
identifies this directory/guide publisher; it is not represented as a tool result.

IndexNow requires an explicit selection. Its dry run audits public pages and
proof, and submits nothing. New/changed URLs must be reviewed canonical pages;
removed URLs must leave the sitemap and return an unredirected 404/410. No empty
selection makes requests. A receipt never proves indexing. Example after a
meaningful PDF-guide change, from `portal/`:

```sh
npm run seo:indexnow -- --urls https://utilibre.org/en/pdf-tools,https://utilibre.org/es/herramientas-pdf
# Only after reviewing the dry run, repeat with --submit once.
```

Public quality gate: verify each advertised operation and limitation; reconcile
EN/ES facts; test disabled-service behavior; check outputs with synthetic data;
review links, source credit, security/network behavior and mobile layout. Fail
publication for a broken primary task or unsupported claim. AI-assisted text is
reviewed against actual application behavior; no fictitious authors or reviews.

## Measurement without visitor tracking

No collector, analytics script, cookies, fingerprinting, extra access logging or
telemetry endpoint is installed. An SEO mandate does not override the no-tracking
decision. There is no cross-subdomain behavioral identifier or uploaded-document
event payload. Portal click counts would not establish tool success in any case.

The local `scripts/report-search-aggregates.mjs` accepts deliberately supplied
aggregate JSON counts, validates them and prints a report. It makes no network
requests. It rejects unknown/raw-data fields; it is **not** a scrubber for raw
queries, private URLs, filenames, IP addresses, form contents or search exports.
Use `--example` for an all-null template and `--help` for the exact schema.

```sh
node scripts/report-search-aggregates.mjs --example
node scripts/report-search-aggregates.mjs --help
node scripts/report-search-aggregates.mjs /path/to/reviewed-aggregate-counts.json
node --test scripts/report-search-aggregates.test.mjs portal/scripts/indexnow-selection.test.mjs
```

Definitions and reporting procedure:

1. **Eligibility/indexing:** weekly public SEO audit plus Search Console/Bing URL
   inspection for home and four guides. Record observed selected canonical and
   inspection date only from the engine's report. Successful HTTP tests do not
   establish Googlebot/CDN access or Google-selected canonical.
2. **Search visibility:** compare successive complete 28-day windows in each
   account, retaining source timezone and preliminary/reporting-lag notes. Review
   pages, languages, country and device; distinguish branded Utilibre/Mycelibre
   terms from nonbranded tasks manually. Upstream names like BentoPDF are not
   automatically Utilibre-branded queries. Suppressed/unreturned rows stay unknown.
3. **Counts/CTR:** provide aggregate impressions/clicks, not raw queries. CTR is
   summed clicks divided by summed impressions, never average row CTR. The CLI
   combines only matching windows/timezones/scopes. Engine counts are not unique
   people; do not force Search Console and analytics totals to match. The compact
   CLI has property/guide scopes, not a full query, country or per-URL dashboard;
   do those segmented reviews in the source account.
4. **AI visibility:** Google generative-AI impressions and Bing AI citations are
   separate counts, not visits, AI CTR or revenue. The Google report can be absent
   for insufficient data. Its unavailable `~`/`-` display values can export as zero:
   the CLI requires provenance and normalizes ambiguous export zeros to null.
   Bing's sample and Citation Share are not complete traffic or market share.
5. **Primary outcome:** define `tool_result_verified` as one completed task whose
   downloaded output the person checks. No real-user event is emitted today.
   For future explicitly approved aggregate evidence, record the task definition,
   deduplication, test/bot exclusion and denominator. `completions / visits` is
   an event ratio only when both counts have matching coverage; otherwise null.
   Operator/synthetic checks must never be mixed with visitor conversions.
6. **Referral/social/organic/AI visits and return use:** unavailable without an
   approved source. Preserve incoming attribution parameters in the browser URL
   while canonicalizing the clean page; this does not collect them. ChatGPT may
   add `utm_source=chatgpt.com`; no existing source here counts those visits.
   Use voluntary public feedback as qualitative evidence, not a fabricated funnel.
7. **Performance:** repeated lab checks are diagnostics. Current good field
   thresholds are p75 LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 separately for mobile and
   desktop. No field dataset or field pass is established; Lighthouse TBT is not INP.

Keep aggregate reports outside public source, with only reviewed summaries in
release notes. Note dates, filters, timezone, row/export limits, suppressed values
and sampling before comparison. Search Console UI exports can cap at 1,000 rows;
paginate supported APIs when used or label extracts partial. No API was called.
Annotate this release; do not infer causality from a subsequent traffic change.

## First distribution packet

No new posts were sent. Prior public-instance work stays in
[public instance submissions](public-instance-submissions.md); do not duplicate
existing PrivateBin listing, Redlib PR 117 or SearXNG request 941. The initial
format is one disclosed project-feedback discussion, followed by personal replies
and a substantive update only if useful. Recheck rules on the posting day.

### First choice r SideProject

Destination: [r/SideProject](https://old.reddit.com/r/SideProject/).
Its observed sidebar invites project feedback and specifies
“Project name - short description” titles. The JSON rules endpoint returned 403;
sidebar inspection is not exhaustive moderator approval. Requires the owner's
eligible Reddit account and explicit posting approval. Assets: four live guide
links, repository source, optional current non-sensitive screenshot. Measure
specific problems reported and voluntarily described successful tasks; referral
traffic remains unavailable without an approved measurement source.

Ready-to-review title: **Utilibre - English and Spanish guides to browser-based PDF and QR tools**

Draft:

> I operate Utilibre, which hosts independently developed open-source applications.
> BentoPDF, Mini QR and Offline QR do the tool work; my contribution is hosting,
> configuration and the bilingual interface.
>
> I added two task pages: combining PDFs or recognizing text in scans, and
> creating QR codes for links or Wi-Fi.
>
> PDF/OCR: https://utilibre.org/en/pdf-tools
>
> QR: https://utilibre.org/en/qr-codes
>
> Selected documents and QR contents are processed in the browser. OCR may
> download components from external providers; local processing does not mean
> zero network activity. The guides explain limits and how to check the result.
>
> Is the choice between merging and OCR clear? If you read Spanish, does
> https://utilibre.org/es/herramientas-pdf make the same choices understandable?

### Conditional second choice r webdev

Destination: [r/webdev](https://old.reddit.com/r/webdev/), **Showoff Saturday only**.
Observed sidebar requires 9:1 participation and no commercial solicitation.
Only proceed if the owner already meets participation rules; no manufactured
engagement. This is an alternative, not simultaneous blanket cross-posting.
Needs owner account, rule recheck and approval. Measure actionable UI feedback,
not backlink totals. No donation pitch.

Ready-to-review title: **Showoff Saturday: a bilingual task chooser for hosted PDF and QR applications**

Draft:

> I maintain Utilibre's portal and deployments. The underlying applications are
> BentoPDF, Mini QR and Offline QR, with their source projects credited.
>
> The interface problem is choosing the right task without learning every app
> name. The PDF page separates merging from making a scan searchable; the QR
> page explains which app to use and how to check a result.
>
> https://utilibre.org/en/pdf-tools
>
> https://utilibre.org/es/herramientas-pdf
>
> https://utilibre.org/en/qr-codes
>
> Source: https://github.com/mycelibre/utilibre
>
> I'd appreciate specific feedback on keyboard navigation, Spanish wrapping and
> whether the processing explanation is clear before opening a tool.

### Screened alternatives and rules

- [Privacy Guides Showcase](https://discuss.privacyguides.net/c/privacy/showcase/13):
  [category rules](https://discuss.privacyguides.net/t/about-the-project-showcase-category/114)
  require one project thread and affiliation/moderator review.
  [General rules](https://discuss.privacyguides.net/guidelines) prohibit AI-generated
  posts. **No paste-ready AI draft provided.** Owner can independently write from
  the verified facts above, disclosing operation and external component downloads.
- [Hacker News](https://news.ycombinator.com/submit):
  [guidelines](https://news.ycombinator.com/newsguidelines.html) prohibit generated
  or AI-edited text, vote solicitation and promotional primary use.
  [Show HN](https://news.ycombinator.com/showhn.html) excludes lists/reading material;
  do not label a directory/guide launch Show HN automatically. Human-authored only.
- [DEV AI policy](https://dev.to/guidelines-for-ai-assisted-articles-on-dev)
  restricts promotional AI-assisted articles; no AI launch draft for DEV.
  Avoid generic directories, paid links, automated comments and backlink quotas.

Reason to reference the resource: reusable synthetic PDF exercises and specific
result-check instructions for bilingual teaching/support, not an exchange of
links. Return path: bookmark the relevant guide or direct tool; download and keep
the result. No newsletter or intrusive capture mechanism is added without a real
publishing commitment.

## Owner tasks and operating schedule

Before interpreting visibility, the owner should:

1. Verify the `utilibre.org` Domain property in Google Search Console using its
   **account-generated** DNS TXT token. Do not invent a token; an existing verified
   property should be reused. Submit `https://utilibre.org/sitemap.xml` and inspect
   the four guide URLs. Set up/reuse Bing Webmaster Tools similarly and submit
   the sitemap there. These do not require visitor analytics.
2. In Search Console **Settings → Search generative AI**, inspect the effective
   value and inheritance for the domain and relevant URL-prefix properties.
   Record the deliberate choice. It is separate from Google-Extended training
   controls. This session could not inspect the account setting.
3. Review initial complete search reports when available; supply only reviewed
   aggregate counts and limitations. Do not translate absent reports to zeros.
4. Choose one distribution draft, check account eligibility/rules and authorize
   posting, or write independently for human-only communities. No third party
   has been contacted by this release.
5. Try the guides on a real phone and a printed QR; report the task/browser/error,
   not confidential documents. Existing backup work remains separately deferred
   by the owner; this task does not open account registrations.

| Window | Owner and concrete outputs | Dependencies and measures |
| --- | --- | --- |
| Days 1–30 | Operator verifies search properties, runs weekly route/task checks, approves one feedback post and records substantive feedback; maintainer corrects demonstrated defects | Account access, posting permission; valid public pages, successful synthetic tasks, source-verified indexing where available; no numeric traffic promise |
| Days 31–60 | Operator compares complete 28-day reports by guide/language/device, reviews query fit and revises instructions; maintainer tests one specific VERT workflow if audience evidence supports it | Sufficient unsuppressed data or qualitative feedback; relevant queries and task friction, not raw impression growth |
| Days 61–90 | Operator retains the useful channel, refreshes changed facts, expands only proven task themes; maintainer resolves demonstrated overlap and rechecks performance/security after releases | Evidence of benefit and maintenance capacity; verified outcomes, corrections and sustainable workload; no automatic content quota |

Diagnostic order: no observed indexing → access/discovery/canonical/content and
reporting delay; indexed with little visibility → demand/relevance/differentiation
and competition; impressions without relevant visits → intent/result context and
titles; visits without useful actions → tool errors, usefulness, trust and flow;
useful actions without returns → first establish whether the task should recur.
No result should be attributed to an algorithm or one edit without supporting evidence.

## Source log

Primary sources fetched on 7 October 2026; dates below identify material changes,
not invented freshness. Competitor/community sources above are evidence, not
authority over project rules. OpenAI Docs guided the separate crawler checks;
Impeccable guided existing-component, bilingual/mobile refinements; Write Page
guided the repository handoff's factual and editorial review.

| Decision | Current primary reference and qualification |
| --- | --- |
| Useful content and AI visibility | [Google AI optimization](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), updated July 10 2026: ordinary eligibility plus Search generative AI control; no special chunking/schema/llms.txt tactic |
| Review AI-assisted claims | [Google generative content](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content), updated October 1 2026; [third-party advice](https://developers.google.com/search/docs/fundamentals/third-party-seo), June 5 2026: external scores are not internal Google data |
| AI setting ownership | [Search generative AI control](https://support.google.com/webmasters/answer/16908024?hl=en), worldwide August 31 2026; account inheritance must be inspected |
| AI reporting limits | [Google AI report](https://support.google.com/webmasters/answer/16984139?hl=en), [June launch](https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports), [September 24 multimodal update](https://developers.google.com/search/blog/2026/09/web-multimodal-in-sc): impressions, not a dedicated AI-click/revenue report |
| Current structured features | [Gallery](https://developers.google.com/search/docs/appearance/structured-data/search-gallery), [changelog](https://developers.google.com/search/updates): FAQ ended May 7 2026; HowTo also retired; [software requirements](https://developers.google.com/search/docs/appearance/structured-data/software-app) do not justify invented ratings |
| Crawl/URL consistency | [Canonicals](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls), [JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap): no guaranteed indexing, accurate or omitted lastmod |
| Change notifications | [IndexNow documentation](https://www.indexnow.org/documentation), [FAQ](https://www.indexnow.org/faq): meaningful new/changed/removed URLs; 202 is key-validation pending |
| Bing controls and reporting | [Guidelines](https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a), [AI Help](https://www.bing.com/webmasters/help/ai-performance-9f8e7d6c), [June 16 update](https://blogs.bing.com/search/2026/6/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare/): sampled citations/share are not visits; noarchive/nocache have distinct content-use consequences. Help pages required browser rendering |
| ChatGPT search versus training | [OpenAI crawlers](https://developers.openai.com/api/docs/bots), [publisher FAQ](https://help.openai.com/en/articles/12627856-publishers-and-developers-faq): OAI-SearchBot and GPTBot independent; fake user-agent checks do not prove genuine crawler access |
| Performance definitions | [Web Vitals](https://web.dev/articles/vitals): field p75 by device, laboratory diagnostics are not a field pass |

## Validation and release checkpoint

Completed locally: four guide routes, generated bilingual PDF samples, shared
SSR metadata/sitemap integration, guide links, strict PDF noindex, scoped IndexNow
and offline aggregate reporting. 70 unit tests, 60 desktop/mobile browser tests
and 16 reporting/notification tests pass. No new package dependency is needed.
Repository typecheck and lint pass. Visual inspection of the production build
confirmed the inherited layout, readable EN/ES guides and no document overflow.
The new text stays around a 70-character measure on desktop and wraps on mobile.
No-JavaScript guide content and PDF actions work. The detector reported no findings.

Before this release the bounded live audit passed all 16 original canonical
routes. QR Tools passed public generation, decode, PNG/SVG/PDF, Spanish mobile,
synthetic-camera and offline-reload checks, with no external requests observed.
An intentional offline check emitted a disconnected-resource console diagnostic;
it is not proof of an online failure. After the owner's targeted Cloudflare purge,
ordinary public PDF requests passed at 12:59:53 UTC: exact two-page A/B merge,
raster-only English/Spanish recognition and searchable one-page downloads. No
failed network requests or application uploads were observed. Existing jsDelivr
and githack downloads remain disclosed. Some cached ordinary scripts retain old
duplicate policy headers but did not block these flows; actual workers now have
the correct policies. No security settings were relaxed.

Reusable tests: `node deployment/toolbox/check-pdf-tools.mjs` and
`node deployment/community/check-qr-offline.mjs`. The PDF check's optional
`--diagnostic-fresh-workers` output is explicitly **not** a production pass.

### Final production checkpoint

Verified on 7 October 2026, completed by 13:13 UTC:

- Deployed source revision `a6690d1625f18e2eb1978e5a7ccdd956d0797515`, following
  the guide/reporting commit `21adc2d`. Both are pushed to GitHub. Only the portal
  container was rebuilt/restarted; no upstream application or security policy
  changed. Final documentation is a subsequent docs-only commit.
- All 20 public sitemap URLs pass the live audit, including canonicals, unique
  metadata, reciprocal language links, initial content, schema and CSP. Four
  practice PDFs return correct content/type and noindex. Known trailing-slash
  duplicates redirect 308; unknown pages and internal build files return 404.
- All four guides have two real public launch links, localized PDF/QR Tools
  destinations, no console errors or horizontal overflow at tested 1440px/390px
  sizes, and only same-origin portal requests. Two representative no-JS routes
  also retain both launch actions. Legitimate incoming attribution survives;
  the canonical remains query-free.
- The 200% text-resize check found a pre-existing rigid header/minimum-width
  problem. The narrow responsive fix lets controls wrap and retains the actual
  320px minimum independently of text size. Updated browser regressions and
  final public checks pass at 780px dark and 375px light with 200% text size.
  Screenshots were visually inspected, not merely captured.
- Final source archive URL linked from `/en/software` returns 200 with the
  matching revision parameter. The existing non-source public configuration
  hash remains `068d41f1b1281e87c0b1d82d584ebccab88f9fdb2058a3b7cb5b2c225feea0bf`;
  Whisper and service/account configuration are unchanged.
- One scoped IndexNow notification for EN/ES home plus the four new guides
  returned **202** after auditing all 20 pages. No other pages or visitor data
  were submitted. Key validation/indexing can still be pending; do not repeat
  this unchanged notification.
- Build, typecheck, lint, FOSS policy, 70 unit tests, 60 browser tests and 16
  reporting/notification tests pass. Full npm audit found zero known advisories
  at the check time, not a guarantee of security. Container is healthy; the final
  observation was 30.47 MiB of its existing 256 MiB limit.

Before/after content: 16 → 20 canonical pages; no task-specific guide → two
substantive bilingual guides; blanket IndexNow selection → explicit bounded
selection; no aggregate reporting helper → locally validated, no-collection
reporter. Browser JS grew from 178.10 kB (56.38 kB gzip) to 191.28 kB (61.58 kB
gzip), chiefly bilingual guide content; final CSS is 24.53 kB (5.58 kB gzip).
No extra browser dependency or third-party resource was added.

The initial public guide-release lab sample (same VM, Chromium, unthrottled,
one visit per route, desktop EN 1440px/mobile ES 390px) recorded LCP
240/180/188/164 ms and CLS 0.0177/0.0040/0/0 for PDF EN, QR EN, PDF ES, QR ES.
These are small diagnostic observations, not a controlled improvement study,
field p75, mobile-network guarantee, or INP measurement. Local preview samples
are not substituted for production. Review captures are retained locally in
`/tmp/utilibre-growth-review/` and `/tmp/utilibre-growth-live/`; the claims and
reproduction commands here persist if temporary files are removed.

### Rollback and remaining dependencies

Preserved pre-growth image: `public-utility-portal:pre-growth-20261007`, with source
revision `c4ffe570f4c0efb850cab8f0ec6073e8dcfc59c9`. Its corresponding archive is
preserved at
`/opt/utilibre/source-update-hyFMh3/previous-utilibre-integration.tar.gz`.
The final image manifest is
`sha256:1063e27d792344d0a34905261af4e523838e8734c30178128c8ee2418066d876`.
No database migration or deletion occurred. Local rollback artifacts are not
an offsite backup.

If rollback is needed, set the private `.env` `PORTAL_IMAGE` to that preserved
tag and `SOURCE_CODE_URL` to the matching GitHub revision, preserve the current
public archive before restoring the paired archive, then run
`docker compose up -d --no-deps --wait --wait-timeout 60 portal`. Do not revert
unrelated working files or restart other services. Recheck health and the old
16-page sitemap; withdrawing new guides would be a reviewed removal, not grounds
to redirect unknown URLs to the homepage. No rollback was needed or performed.

Local/reporting tools and launch materials are complete. Search Console/Bing
verification, effective Google AI setting inspection, actual reports and new
community-post approval remain external owner dependencies. Real indexing,
rankings, traffic, AI citations, task completions and repeat use remain
**unavailable**, not measured successes or zero activity.

## Guatemala CV focus — 6 November 2026

Improve the existing Spanish CV guide rather than introduce duplicate country
landing pages. Primary outcome: the visitor prepares, downloads, reopens and
checks a usable CV. The account-free local OpenResume builder is the default;
Reactive Resume remains a separate account-based option. EN content stays at
its existing guide URL, with reciprocal language links and self-canonicals.

Demand basis: the operator reported 22,200 national monthly searches for
“curriculum vitae”; the source, period and geographic settings have not been
supplied, so this is not a verified volume or traffic forecast. Google's
[Keyword Planner definitions](https://support.google.com/google-ads/answer/3022575?hl=en)
explain rounding, close variants and location/network settings. Search inspection
on 6 November found local free-PDF competitors at
[MiTrabajoGT](https://mitrabajogt.com/crear-cv/) and
[RRHH Guatemala](https://rrhh.com.gt/curriculum-vitae-sin-experiencia/).
Those observations establish comparable offers, not rankings, volumes or an
independent audit of their privacy claims.

Initial query families: curriculum vitae / hoja de vida; crear curriculum gratis
PDF; curriculum sin experiencia Guatemala; ejemplos para primer empleo.
Use one substantial page until actual queries justify a distinct destination.
The original examples, Spanish controls, reliable native export and specific
privacy instructions provide the value. No keyword density, fake ATS guarantee,
review markup or “most popular” claim is added.

Prepared outreach draft (not sent; operator involvement disclosed):

> Mantengo Utilibre, un proyecto voluntario de herramientas gratuitas. Preparé
> una guía para crear y descargar un currículum en PDF sin abrir una cuenta.
> Incluye tres ejemplos ficticios: primer empleo, atención al cliente y apoyo
> administrativo. Si trabajás con estudiantes o personas que buscan empleo,
> podés usarla en una actividad y contarme qué paso resultó confuso.
> https://utilibre.org/es/guias/curriculum-local

Use the printable guide and its locally hosted PDF/TXT examples as a small
workshop packet. Participants should start with fictitious details and keep
real CVs on their own devices. A teacher, employment adviser or community group
can share the ordinary guide URL; do not add tracking parameters or collect CVs.
No outreach, third-party contact, affiliation or placement is claimed.

Measurement: the operator can use existing Search Console, filter country
Guatemala and the canonical guide URL, then compare 28-day periods for queries,
impressions, clicks and devices. Baseline data was unavailable in this task;
missing data is not zero. Search Console does not measure PDF completion.
Use voluntary task feedback and synthetic workflow tests for that outcome,
without collecting names, documents, visitor events or download histories.
Do not install analytics. Check the live URL in Search Console and retain the
existing sitemap; a successful submission is not proof of indexing or ranking.

Next review: after enough Search Console data accumulates, improve the visible
instructions for demonstrated query needs. Before wider promotion, obtain a
voluntary real-phone check of typing, download location and sharing with
fictional information; desktop touch emulation is recorded separately.
