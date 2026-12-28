# Structables

Operator-requested addition, 27 October 2026; refreshed 24 November 2026. Structables is Private.coffee's
complete AGPLv3 Instructables reader, version 0.4.6, source revision
`2f6b7965b2427d4d57d65388bd5fd7f0a4358661` (19 October). Use the canonical
Forgejo repository: the GitHub mirror is older. No Instructables login or
personal token is used. Native public-site search key discovery is upstream
behavior, not a Utilibre credential service.

## Rebuild and verify

Run `sh deployment/structables/prepare.sh /absolute/new/candidate`.
It verifies exact source and integration hashes, applies the reviewed patches
without fallback, downloads hash-pinned wheels and exact Alpine security
updates, builds with networking
disabled, then runs offline tests. It never deploys. The existing daily
maintenance inventory reads the catalogue provider; the existing image scanner
covers running containers. No new scheduler or LLM is involved.

The full build above is a source test. For an incremental candidate,
keep the December 21 BusyBox and SQLite repairs. The parent of
`Dockerfile.capacity` must resolve locally to
`sha256:6aa46a15da96a3e9f3e562ca2200a36da98445ee215b32e20cb3964346690a0d`.
The [maintenance record](../../docs/records/maintenance-2026-12-21.md)
identifies the package sequence. Stop on drift. Copy `wsgi.py`, `safe_http.py` and
the five files named by `lazy-start.patch` from the patched checkout,
preserving their paths under `source/`. Use an empty context with
`Dockerfile.capacity` as its Dockerfile. The Dockerfile checks each input
and output. Use `docker build --network=none --pull=false` and repeat both
the policy test and `sh deployment/structables/check-capacity.sh "$image"`
on the resulting image ID. A successful build grants no release approval.

Python's official Alpine image is digest-pinned. Runtime dependencies are
Flask, BeautifulSoup, Markdown2, Gunicorn and their locked dependencies. The
only added processing dependency is [nh3](https://github.com/messense/nh3), an
MIT-licensed HTML sanitizer wrapping the established Ammonia sanitizer. It
cleans source HTML; it does not implement the reader. Dependency licences are
retained in package metadata; the original source LICENSE remains intact.

Check `test_policy.py`, then privately test the native Search form, a project
with numbered steps and pictures, the privacy page and representative narrow
layout. Inspect browser requests; no unrelated origins or automatic embeds
may load. Inspect one valid proxied image and forbidden proxy addresses. Do not
count a 200 page or an empty project grid as a successful reading workflow.
Scan the exact candidate image using the existing private security database;
record its identity/date and do not call an archived scan current clearance.

## Scope of the local changes

- `upstream.patch`: route all upstream fetches through `safe_http.py`, bound
  native JSON cache entries to 32/worker and reuse to 15 minutes, sanitize
  upstream HTML through nh3, remove request-bearing traceback output, and
  recognize the upstream's `embedType: NONE` as an ordinary step image.
- `lazy-start.patch` moves search configuration discovery and project
  refresh out of worker startup. Search retries discovery after five
  minutes if the provider is unavailable. Neither startup nor health
  needs an upstream response. Project rendering uses a separate step list
  so repeated views cannot add extra Supplies steps to a cached model.
  Missing optional media fields and unsupported embeds no longer prevent
  reading the instructions.
- `safe_http.py`: HTTPS host allowlist, no environmental proxy or redirects,
  ten-second socket timeout, eight-MiB response bound. Exact known upstream
  hosts only. No arbitrary host fetches or visitor headers are forwarded.
  During a web request, transport requires a reader slot before opening
  a connection. A slot already held by that request is reused.
- `wsgi.py`: native Flask/Gunicorn integration, HTML sanitizer, narrow method
  and form limits, CSP, no-referrer/noindex, safe media download headers,
  health and fixed corresponding-source routes. Public cron and frame routes
  are disabled. The source archive is marked no-store so a corrected bundle
  is served immediately. The native theme script is hash-authorized; no telemetry.
- `privacy.md`: uses the upstream-supported policy file, with catalogue and
  exact-source links. Native upstream identity and notices remain.

## Deployment and public edge

Reserved backend port: **3242**. Intended URL:
`https://structables.utilibre.org/`. Edge routing is on the separate Caddy VM.
Use the Caddyfile here, setting its existing `UTILIBRE_APP_IP` environment
variable. Keep global access/error logging exclusions in place. DNS already
resolves through the existing Cloudflare setup. The October image-retrieval
blocker passed its 24 November retest; public HTTPS, a real search/project
journey and portal activation are recorded in
`docs/records/reference-readers-2026-11-24.md`.

Validate with `docker compose --env-file .env -f deployment/structables/compose.yaml config --quiet`.
The service binds only `PRIVATE_BIND_IP`; no wildcard, database or cache port.
Use the existing edge-only firewall policy. Runtime budget: 384 MiB, one CPU,
64 PIDs, backlog 16 and 35-second worker timeout. The reader uses three
synchronous Gunicorn workers. Two file locks on the private
container tmpfs cap simultaneous upstream readers at two, including streamed
responses. The third worker can serve local requests, including
channel redirects and fresh worker-local JSON hits on individual project
and member pages. A cold project, member profile or picture can wait up to
100 ms for a free slot. After a full document wait, that worker skips
further document waits for one second. A busy reader returns 503 with
`Retry-After: 5` and `Cache-Control: no-store`. No request is automatically
replayed. This helps short bursts, while sustained demand can still exceed
two readers.

The capacity test holds two streams open, verifies a warm profile, rejects
a cold document and a third stream, checks local health and then confirms
recovery. The policy tests also cover expiry, worker backoff, article
rendering, release on disconnect and the transport gate. Run these with
`--network=none` and fictional data. Keep live provider checks separate.
`/healthz` measures local readiness and makes no upstream query.
Media caching is disabled. JSON memory is ephemeral, with no
content backup. Browser history/downloads/theme and source-provider retention
are separate. No registration or uploads are offered.

Before exposing the route, run
`deployment/reference-readers/publish-source.sh structables /absolute/candidate /absolute/archive`
to package the complete reviewed `source` tree plus
Dockerfile, requirements.lock, upstream.patch, safe_http.py, wsgi.py, tests,
prepare script, input hashes, the shared Alpine package manifest, compose
config, policy and this README as
`/opt/utilibre/toolbox-public/structables-utilibre.tar.gz`. Do not include the
private evidence directory, `.git`, secrets, runtime state or fetched content.
The native policy page links `/utilibre-source/structables-utilibre.tar.gz`.

Portal integration: `publicStructablesUrl` / `PUBLIC_STRUCTABLES_URL`, stable
ID `structables`, Search and reading group, bilingual task/help and guide.
Add the ID to `LISTED_SERVICES`; add to `ENABLED_SERVICES` only after public
verification. Search terms in native GET pagination can appear in browser
history; no-referrer and request-log suppression prevent extra disclosure.

## Rollback

Keep the previous Compose pin, image ID, matching source archive and
checksums before an authorized change. Verify the effective project from
the running service, since its name may differ from the YAML default.
Stop promotion on an identity, source, scan or capacity mismatch. For
failed health, reading, media or source checks, restore the previous pin
and matching source, then recreate only `structables` in the same project
with the same private environment and `--no-deps --no-build --pull never`.
Repeat health, source digest, privacy and approved reading checks. Keep
the public routes and LibRedirect destinations in place. There is no
persistent account or content migration.

## Evidence

Private evidence directory:
`/var/lib/utilibre-maintenance/structables-20261027/`. The final public-facing
state and unresolved checks are recorded in `docs/records/structables-2026-10-27.md`. Do not publish
raw upstream HTML, IP-bearing headers or browser captures as audit artefacts.
