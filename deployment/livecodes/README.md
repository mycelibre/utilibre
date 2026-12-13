# LiveCodes on Utilibre

## Release and privacy

LiveCodes v49-p2 is available at [html.utilibre.org](https://html.utilibre.org/). The upstream release is MIT
and supports [static self-hosting](https://livecodes.io/docs/features/self-hosting/).
The hosted upstream already gives visitors free access. Utilibre's deployment
offers a focused English/Spanish HTML workflow and an instance-operated preview
and editor asset path without a vendor login or sharing backend.

The [input manifest](inputs.json) pins the upstream release digest, exact source,
the upstream v9 sandbox and the browser dependencies needed in Lite mode.
`prepare.py` checks the downloads before extraction, retains licenses, and
applies reviewed bundle edits to point to the local sandbox and assets, omit the
remote polyfill, and narrow iframe permissions. The toolbar uses the upstream SDK
for editing, rendering, and generated HTML. The supported languages are HTML,
CSS, and JavaScript. Preview iframes use a distinct origin and a restrictive CSP.
The browser's opaque-origin compiler worker can load one public bootstrap
script under a cross-origin resource policy. The preview blocks external assets,
forms, and popups. Files opened outside the editor follow the browser's normal
navigation and loading rules.

The instance uses one static server and two explicitly named virtual hosts.
There are no accounts, server-side runs, upload endpoints, analytics, project
storage, or sharing API. Imports up to 2 MiB are read as UTF-8 by the browser.
The active tab holds the work. Save or delete local files using your own device.
Site preferences may persist in browser storage. The origin access log and Docker
logging are disabled. Cloudflare, the separate Caddy edge and the host can retain
request metadata. Browser code is neither logged by nor sent to the origin by
the editor workflow.

## Private preparation

Run from the repository root:

```sh
python3 deployment/livecodes/prepare.py /opt/utilibre/livecodes/v49-p2
docker compose -f deployment/livecodes/compose.yaml config --quiet
docker compose -f deployment/livecodes/compose.yaml up -d
curl -fsS -H 'Host: html.utilibre.org' http://127.0.0.1:3250/healthz
```

Preparation is an atomic promotion to a new directory. It refuses to modify
an existing release. The currently maintained static-serving runtime uses
a read-only root, a read-only release mount, an unprivileged user, no Linux
capabilities, 64 MiB RAM, 0.25 CPU, and 32 PIDs. The staged release occupies
about 6.2 MiB and the idle container measured 2.34 MiB RAM. Back up or version
the manifest, integration files, and operator routing configuration. There is
no document volume to back up.

## Public activation

The application VM listens at `10.10.1.43:3250`. Keep the bind setting in
`deployment/livecodes/.env` so regular Compose updates reuse that address.
TCP 3250 is listed in the managed edge-only HTTP-origin policy. The dedicated
[ingress rules](ingress.nft) filter all incoming interfaces before Docker
rewrites the destination. They allow Caddy at `10.10.1.3` on the private LAN
interface and drop direct ingress to the isolated container listener.

The application VM installs `ingress.nft` as
`/etc/utilibre/livecodes-ingress.nft` and enables the
[LiveCodes firewall unit](utilibre-livecodes-firewall.service) before Docker at
boot. If replacing the application VM, install and start that unit and verify
the managed edge policy before rebinding the service. When retiring LiveCodes,
stop its listener before disabling the unit and removing the
`inet utilibre_livecodes` table.

Merge [the Caddy site block](Caddyfile.livecodes) into the separate edge host's
existing configuration, preserving its TLS policy. Validate the complete
Caddy configuration before reloading. The existing proxied wildcard DNS covers
both hostnames. Keep Cloudflare and Caddy from injecting scripts or overriding
CSP, noindex, referrer policy, and the sandbox's framing policy. In particular
a global `X-Frame-Options: SAMEORIGIN` on the sandbox prevents the editor
from embedding it. The origin allows only GET and HEAD.

Verify public editor and sandbox responses, English and Spanish launch, local
HTML import, live editing, an interactive preview, and standalone export.
Verify that the public sandbox only serves its two fixed documents and that
neither app origin is indexable. Check app-port denial from non-edge hosts.

After both HTTPS routes pass, set `PUBLIC_LIVECODES_URL=https://html.utilibre.org/`
and append `livecodes` to `ENABLED_SERVICES` in the root environment. Build the
portal from `portal/Dockerfile`, retain its live predecessor tag, and recreate
only `portal`. Verify the catalog and Software entries, both canonical guide
URLs and their reciprocal language alternates, sitemap inclusion, and live
status. See the [English guide](https://utilibre.org/en/guides/html-editor) and
[Spanish guide](https://utilibre.org/es/guias/editor-html). No upstream instance-list
submission workflow was found.

## Maintenance and rollback

Prepare any new review in a separate version directory. Recheck the manifests,
license evidence, local renderer handshake, network requests and browser file
round trip. Update the version bound by Compose only after passing the private
test. Revert to the earlier staged version if a release fails. If taking the
tool offline, remove its portal enablement and public edge route and stop the
isolated Compose service with `docker compose -f deployment/livecodes/compose.yaml stop`.
Downloaded files stay with their owners. No database restoration is involved.
