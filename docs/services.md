# Services and upstream applications

For the current product inventory use `portal/scripts/service-policy.ts`
and [current operations](current-operations.md). The dated observations
below describe the release tested then. Compare the independent checklist
and approved probe destinations with the selected release. A catalog
shortcut shares its parent provider. A missing observation is unknown.
The [maintenance handoff](records/safeguards-2026-12-23.md) lists export
guides pending native revalidation and the verification boundaries.

11 October maintenance: FreshRSS is now **1.30.1** with closed registration and
the existing text-first/privacy configuration. Its narrowly scoped native
internal-host allowance preserves RSSHub only. [Security update, tested restore
and rollback](updates.md#freshrss-security-update).

TeXlyre 0.13.0-p1 is served at `https://latex.utilibre.org/` (private port 3226).
Local browser compilation and project/PDF export use the complete upstream app;
no server compiler, cloud account or collaboration service is added.
[Privacy, tested workflows, asset budget, guides and rollback](records/texlyre-2026-10-11.md).

11 October addition: LibreSpeed Go 1.1.6-p1 is installed and checked on
`10.10.1.43:3225`, with public destination `https://speed.utilibre.org/`.
The 12 October 19:13 UTC read-only DNS check confirms its A record remains
DNS-only, with no AAAA or CNAME record. The complete bilingual browser flows
passed on 11 October over LAN routing to the real HTTPS edge; these were not
calibrated external ISP benchmarks.
[Installation, limits, bilingual guides, verification and LaTeX/chat decisions](records/librespeed-latex-chat-2026-10-11.md).

Creative batch, 7 October 2026 (static applications; no accounts):

| Application | Public address | Private edge target |
| --- | --- | --- |
| Excalidraw | https://whiteboard.utilibre.org/ | 10.10.1.43:3164 |
| SVGEdit | https://svg.utilibre.org/ | 10.10.1.43:3165 |
| CyberChef | https://cyberchef.utilibre.org/ | 10.10.1.43:3166 |
| Image Scrubber | https://scrub.utilibre.org/ | 10.10.1.43:3167 |
| Markmap | https://mindmap.utilibre.org/ | 10.10.1.43:3168 |

See the creative-batch section of [toolbox review](toolbox-review.md) for
scope, disabled features, dependency limitations and exact reproducible checks.
Caddy remains on its separate VM; merge `deployment/toolbox/Caddyfile.tools`.

Utilibre operates a reviewed collection of independently maintained FOSS
applications. Admission depends on a real hosting access gap as well as
license, safety, privacy, resource, export, deletion, and maintenance review.
See [`FOSS_POLICY.md`](../FOSS_POLICY.md).

A service is public only when the catalog, runtime enablement, private
listener, edge route, and current checks agree. This document is not an uptime
promise.

Public web routing was rechecked on 12 October 2026: Search, Binternet,
newsletters and aliases currently use Cloudflare's HTTP proxy before the
separate Caddy edge. They must not be described as DNS-only web services on
the basis of the historical 9 October observations. Native TURN and Mumble
retain separate DNS-only records. See [current edge routing](edge-routing.md)
and [the SearXNG listing requirement](searxng-public-instance.md).

## Operated public services

The live inventory includes the October 7 ZIP Manager, RAWGraphs, AudioMass,
miniPaint, Excalidraw, SVGEdit, CyberChef and Image Scrubber additions, plus
direct links to six tasks within OmniTools. Those
shortcuts are not separate hosted applications. See the concise
[current tool list](../README.md#tools) and machine-readable
[delivery checklist](../deployment/community/delivery-checklist.json).
See [account access](account-access.md) for the withdrawal groups and the
[operator procedure](account-withdrawal.md) for recovery requirements.
Rallly, Vikunja and Wishlist retain guest participation. Actual Budget offers
local budgets and approved server sync. Utilibre self-registration stays closed.
FMD and Pollaris
have their own application-specific access and abuse controls.

BreezeWiki and Rimgo were [retired on 22 December](security-priorities.md#retired-readers).
Dumb and LibreMDB still have upstream limitations. Password-protected Mumble passes outside-network
authentication and TCP voice loopback; public UDP audio remains unverified.
Current endpoints, licensing, privacy boundaries and workflow checks are in
[the deployment review](toolbox-review.md); [operations](expanded-operations.md)
records the newer ports, backup timers and alerting.

The original services retain these boundaries:

| Application | Practical role and boundary | Access |
| --- | --- | --- |
| SearXNG | Metasearch. Utilibre sends queries to selected external engines and returns their results. Additional independently operated instances support SearXNG's decentralized model. | No application account |
| FreshRSS | Persistent RSS/Atom reader. The server stores subscriptions, reading state, preferences, and account data. | Operator-provisioned accounts; a request workflow is planned but not yet open |
| Redlib | Alternative Reddit frontend behind Anubis. It retrieves pages and proxies media through Utilibre; Reddit may change or block its upstream technique at any time. | No Redlib account; a browser challenge normally requires JavaScript |
| PrivateBin | Encrypted-paste service. Encryption/decryption happen in the browser; the server stores ciphertext without the URL-fragment key. Attachments up to 25 MB; maximum expiry one week, on backup-excluded temporary storage. | No account |

Exact versions, source revisions, image digests, licenses, and local
modifications are recorded in
[`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) and the additional
stack's
[`SOURCE_MANIFEST.md`](../deployment/utilibre/SOURCE_MANIFEST.md).

Redlib maintenance, 29 October 2026: the selected listing and comments repair is the
`polak14/redlib` fork at `29f18352cf54be4ffe579f773552acd0c45cdd08`, with
Utilibre's exact local patches and maintained runtime. Its Cargo version is
0.36.0; this is not the official Redlib 0.40 release. The native GraphQL path,
media privacy, continuation links, build provenance and dependency lock are
covered by the [replay recipe](../config/redlib/README.md). See the
[dated release evidence](records/redlib-threads-2026-10-20.md) for tested
behavior, production state and remaining limits. SearXNG and Redlib's public
URLs and submitted listings are unchanged.

## Internal support

RSSHub is intended as an internal source for operator-approved FreshRSS feeds.
FreshRSS reaches it on the additional stack's internal backend; RSSHub also
needs a non-published egress network to contact source sites. It has no host
port, public edge route, public catalog card, or generic route-index promise.

The stock RSSHub runtime does not technically allowlist routes. A provisioned
FreshRSS user who can submit an arbitrary subscription URL may be able to
address other RSSHub routes by Docker service name. Enforce a route boundary,
add an intermediary that does, or explicitly accept and contain that surface
before opening accounts to unrelated users. Operator guidance alone is not an
access control. Every intended route still requires review of its target site,
data flow, stability, legal and abuse considerations, and maintenance cost.

The two Valkey instances, PostgreSQL, and Anubis are also support components,
not end-user products. Their cache, database, or metrics ports must never be
published.

## Portal boundary

The TypeScript/Vite portal provides bilingual discovery, access labels,
source and license links, privacy explanations, and high-level point-in-time
status. It has no account database, advertising system, or behavioral
analytics. Its server exposes fixed configuration and status functions; it is
not a generic proxy or utility backend.

The browser-side Reddit URL router is narrow integration glue: it validates an
allowed Reddit destination and opens the matching path on the configured
Redlib origin. Redlib, not the portal, performs the requested browsing task.

## Data labels

- **Browser** means task data is processed by code in the visitor's browser.
  It does not mean that no page assets or metadata are requested.
- **Utilibre server** means an operated application receives, processes, or
  stores some task or account data.
- **Intermediary** means Utilibre contacts another service or website for the
  visitor's task.
- **External** means the browser navigates to or contacts a service that
  Utilibre does not operate.

Read [`privacy.md`](privacy.md) for recipients, logs, cookies, storage, and
retention details.

## Account direction

FreshRSS remains provisioned-only until the operator publishes the request
channel, quotas, export and deletion procedure, inactivity policy, backup
scope, RSSHub/arbitrary-feed boundary, and retirement terms. Documentation may
describe this direction but must not claim that applications or account
requests are already open.

## Deployment ownership

The repository-root Compose project runs the portal, SearXNG, its private
Valkey, and the Anubis/Redlib pair. The separate `utilibre-services` project
runs FreshRSS, PrivateBin, internal RSSHub, PostgreSQL, and a private Valkey.
Toolbox, identity, expanded and community applications use additional isolated
Compose projects under `deployment/`. The Cloudflare/Caddy public edge is
managed separately; Binternet also has a separate Tor onion gateway. See
[`architecture.md`](architecture.md), [`configuration.md`](configuration.md),
and [`deployment.md`](deployment.md).
