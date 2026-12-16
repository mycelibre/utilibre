# Keyoxide · private evaluation, 16 December 2026

**Disabled.** The `private-evaluation` profile has no auto-start, no automatic pulls, no persistent volume and no installed route. No service is enrolled. [Keyoxide’s self-hosting guide](https://docs.keyoxide.org/guides/self-hosting/) describes the upstream configuration. This recipe targets [keyoxide-web 5.1.0](https://codeberg.org/keyoxide/keyoxide-web/src/commit/3f51dc5c8cd53af0a3f123856620fad3c02c07fb), AGPL-3.0-or-later. The published tag dates to December 2024. Review the upstream’s current maintenance and dependency status before considering public use.

## Deliberately limited service

**SERVER + EXTERNAL.** A visitor enters a public 40-hex OpenPGP fingerprint. Our server receives it and retrieves a public key from keys.openpgp.org. The application rejects a different returned fingerprint. For GitHub claims the browser requests Gist data through our gateway, which sends the 32-hex Gist ID to api.github.com. The upstream doipjs library checks the claim in the browser. The providers see the server IP, time and identifiers. Their retention is outside our control. An account claim is not proof of legal identity.

**SERVIDOR + EXTERNO.** La consulta envía la huella pública de OpenPGP al servidor de Utilibre y a keys.openpgp.org. GitHub recibe el identificador de Gist cuando corresponde. Esos sitios ven la IP del servidor, la hora y los identificadores. Utilibre no controla cuánto tiempo conservan esos datos. El navegador verifica la prueba. Una coincidencia no acredita una identidad legal.

The input, limits, disclosures and source link are bilingual. The upstream interface remains in English. Other providers, addresses, arbitrary keyservers, messages, uploads, generic proxy routes and writes are unavailable. A failed or unsupported check is inconclusive. The two fixed provider paths are enforced by nginx. No free-form request URL is forwarded. Browser connections are restricted to the same origin. The application has an internal network only. Provider requests omit inbound headers and bodies. Response redirects are not followed. Application and gateway request logs, telemetry integrations, avatar requests and key caching are disabled.

The sole published port in Compose is loopback `127.0.0.1:13264`. Port 8081 is an unpublished gateway endpoint for the Node container. Limits are global. Key and profile lookups each allow 6 per minute plus a burst of 2. Gists allow 1 per minute plus a burst of 3. The gateway allows 10 simultaneous requests, caps Gist transfer at 128 KiB/s per request, and source downloads at 2 MiB/s each. Provider connection and idle read limits are 3 and 9 seconds. Node accepts at most 256 KiB in 8 seconds per key or Gist. The Gist response includes only the contents of complete proof.md and openpgp.md files. Upstream traffic in flight can exceed the limit. Both health checks read the local search form without contacting providers. Node gets 256 MiB and 0.6 CPU. nginx gets 64 MiB, 0.25 CPU and an 8 MiB ephemeral work area. Each container has a 40-process limit. These ceilings have not been load tested.

## Prepare and test without activating anything

Use a disposable non-root worker with no production files, socket, credentials or other applications. Use a clean HOME, TMPDIR and npm_config_cache under `/var/tmp/codex/keyoxide-YYYYMMDD/`. Allow 2 GiB free scratch and at least 8 GB available RAM. Serialize builds. Use the reviewed Linux amd64 Node 24.22.3, npm 12.2.3 and Git. Use a separate input-only stage for downloads.

1. Fetch the [upstream tarball](https://codeberg.org/keyoxide/keyoxide-web/archive/5.1.0.tar.gz) into ARCHIVE with an upper bound of 16 MiB. Verify SHA-256 `51e73826f242da485d831fd99ed94207038dd81b7c916071175ff6ba75d8aad5`. Extract only package.json and package-lock.json from keyoxide-web/ into a fresh directory. Check package-lock.json against `f7e6a34f4d3b91013be72a768549d314f651cc2b1c6f104eb6e6237627636e42`. The pinned lock uses registry.npmjs.org and integrity checks for all packages.
2. In that directory prime the cache with `timeout 130 npm ci --ignore-scripts --no-audit --no-fund --maxsockets=6 --fetch-retries=1 --fetch-timeout=16000`. Discard this unpacked copy.
3. Switch to a loopback-only network namespace. Set gateway to 127.0.0.1 **only in that sandbox’s hosts file**. Supply the empty environment with PATH, HOME, TMPDIR, npm_config_cache and the reviewed executables, including Python 3.11+, GNU tar, nginx and its public CA bundle. Run from this deployment directory. OUT must be an absent absolute scratch path.
4. For browser acceptance, copy the portal’s locked `playwright-core` 1.62.1 package and Chromium headless shell 151.0.7922.34 (Playwright build 1234) into the worker read-only. Export `PLAYWRIGHT_CORE` as the absolute package directory and `CHROMIUM` as the absolute executable path. Leave the host browser profile and project tree outside. Use an empty disposable home and a writable disk-backed TMPDIR.

```sh
timeout 240 ./prepare.sh "$ARCHIVE" "$OUT"
(cd "$OUT" && sha256sum -c SHA256SUMS)
timeout 45 python3 -IB test.py "$OUT"
timeout 110 python3 -IB test.py "$OUT" --browser
docker compose --env-file /dev/null -f compose.yaml --profile private-evaluation config -q
```

The last line is a separate offline configuration check. It requires the Compose plugin, with no daemon access. Delete disposable caches after verification. The local trial used a network namespace restricted to loopback, no capabilities, read-only host tools, disposable writable scratch and Debian nginx 1.26.3 for fixtures. Both upstream and patched npm builds succeeded with one static bundle size warning. Node warned about a deprecated punycode dependency. The production bundle was ~10 MiB without the source archive. Offline tests passed for the disclosure, source download headers, public-key fixture and mismatch, allowed and rejected routes, actual positive and negative doipjs claims using simulated Gist replies, and the 429 limit. Compose rendered successfully. The mock substitution replaces the two outbound TLS destinations with a loopback HTTP server. This does not test live provider responses, TLS, Docker networking or the pinned container images.

Run both test commands. Each starts a fresh gateway so the original rate limits remain in force. Browser acceptance uses a synthetic public key with two GitHub Gist claims and an unsupported DNS claim. At 390 and 1280 pixels it requires one matching proof, one mismatch, an explicit skipped-claim message and a working fingerprint QR. The key lookup and both Gist requests must pass through the gateway. Chromium must make no external requests or trigger content policy violations. The desktop pass also downloads the source and compares its digest. At the real transfer cap this takes about half a minute. A missing browser or failed check blocks acceptance.

### Isolated container acceptance

Use the app's Compose init setting so the runtime forwards stop signals to Node. Check that the app and gateway both stop on SIGTERM without a forced kill. A direct Node process as PID 1 required a forced stop in the container rehearsal.

For a separate image rehearsal, place fresh app and gateway containers and the unprivileged test worker in one disposable network namespace containing only loopback. Use private runtime state and no production socket. Give the app the test origin `127.0.0.1:8080` for DOMAIN and PROXY_HOSTNAME and set both schemes to http. Resolve gateway to 127.0.0.1 inside the app and worker. In a disposable copy of nginx.conf replace `http://app:3000` with `http://127.0.0.1:3000` and both `https://keys.openpgp.org/` and `https://api.github.com/` with `http://127.0.0.1:8801/`. Mount this copy read-only in the gateway for the test only. Keep the image, routes, limits and packaged source untouched.

After both local health checks pass, run the following in the same worker as the previous tests. It starts the mock providers, exercises the existing HTTP and library assertions against the running pair, and checks the full source download against the prepared archive. Do not use a gateway with real provider routing.

```sh
timeout 100 python3 -IB test.py "$OUT" --attached
```

## Publication and remaining gates

The build emits `utilibre-source.tar.gz` with the original archive, patched tree, pinned dependency files, installed modules, licenses, build recipe and deployment files. The gateway serves this exact file at `/utilibre-source.tar.gz`, linked from every application page. Inspect the archive and confirm complete corresponding source, dependencies, notices and redistribution rights before publishing. Retain the matching archive with each immutable release. Never put secrets, environment exports or live data there.

Keep the build output untouched through acceptance. The browser test checks the integration file list and bytes, the original tarball and dependency lock, each runtime file and the complete uncompressed tar stream against that build. Preserve the resulting `SHA256SUMS`, the source archive and both image digests together in the private release record. Check the source digest through the authorized route before exposing a candidate. A matching digest confirms delivery of that archive. It cannot establish independent build reproducibility or settle licensing questions.

A separate isolated evaluation host can stage this without a new production VM. Reuse an approved worker with an independent network and resource limits. The private profile itself would make external requests on use. Do not start it on a live application VM. Before any authorized trial, obtain separate permission for provider contacts and request budgets, check that the loopback port is available, and enforce outbound policy for the two providers with approved DNS and a total traffic budget. The configuration restricts ordinary requests, but is not a host firewall. Verify access from the internal network, DNS isolation, privacy, browser rendering, rejected requests, real key/Gist pairs, source download and image compatibility.

For a later approved isolated image build, copy only Dockerfile, nginx.conf, runtime and utilibre-source.tar.gz from OUT into a fresh context. Keep file permissions intact. Build targets app and gateway with the pinned bases, offline instructions and no automatic pulls. Bind their image IDs to the two local tag names in compose.yaml and verify the IDs before launch. The scratch source and cache directories must stay outside the context. The OCI rehearsal created local candidates. No images or routes were deployed.

A public release would also require a reviewed portal provider, bilingual guide and disclosure, health and maintenance coverage, a separately approved edge-only gateway binding, DOMAIN and PROXY_HOSTNAME set to keyoxide.utilibre.org, and SCHEME and PROXY_SCHEME set to https. The [Caddy snippet](Caddyfile.snippet) is an inactive example for that later review. It cannot reach the local evaluation listener from another VM. Publish and test the source offer before listing. Roll back by withdrawing the isolated route and restoring the previous matched images and source if one exists. There is no user database to migrate.
