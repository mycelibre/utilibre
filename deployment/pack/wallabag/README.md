# Wallabag repair and deployment — 10 October 2026

Backend deployed on `10.10.1.43:3177`; public `https://wallabag.utilibre.org`
passes authenticated workflow and isolation checks on **10 October 2026**.
This supersedes the former Cloudflare 525 observation. Native accounts remain
operator-approved; public registration and API clients remain disabled.

## Dependency cleanup on 23 December 2026

The [source supplement](https://tools.utilibre.org/utilibre-source/wallabag-app-20261223-source.tar.gz)
contains the offline build context and instructions for
[`Dockerfile.runtime-cleanup`](Dockerfile.runtime-cleanup). Verify SHA-256
`d78be0c55803f3df0228711353dbc89316551d2e6d743da4f2e55318a91483c3`
before extracting it. Use the [22 December image](../../maintenance/runtime-20261222/inputs.json)
with ID `sha256:1c426a2fdfa407182efb0176d0c4912d5c2a7a20a2d88be5a58062ef9569bf36`
as the parent and rollback image. The deployed amd64 image ID is
`sha256:6ca71d872621696cedbb2f59765619c5d4c8b2f7e00592ff05da10dfaebaa76a`.

The disabled Sentry integration no longer pulls in `sentry/sentry-symfony`,
`sentry/sentry`, `jean85/pretty-package-versions` or
`symfony/psr-http-message-bridge`. Offline Composer resolution kept all
remaining package versions. The signed Alpine 3.24 package
`sqlite-libs-3.54.1-r1` contains the same shared library bytes as r0.
The package revision cleared a scanner match without changing SQLite code.
Two OTPHP matches remain for review against the existing backport.

Isolated checks included restoring an encrypted backup, signing in with
MFA and exporting a private article on both images. After rollout we
checked the local service, changed paths and container boundaries. The
public checks below describe the earlier October release.

## Public verification — 10 October 2026

`node deployment/pack/wallabag/check-public.mjs` passed through normal public
DNS and HTTPS: password and native MFA/CSRF, owned-page saving and reload,
JSON/TXT/PDF/EPUB exports reopened with text verified, account A/B and anonymous
denial, native article deletion, secure HttpOnly cookies, disabled image/API/
registration/sharing routes, and no-store/noindex/no-referrer headers. No outside
browser HTTP response, runtime script error or failed local asset was observed.
The existing local PDF.js viewer checks PDF output; no new PDF dependency was
installed. Temporary native accounts and their articles were removed afterward.

Linux Chromium desktop (1280px) and mobile-width emulation (390px) passed; this
does not establish physical-phone/Windows/Opera or native-client compatibility.
Private evidence: `/opt/utilibre/reports/wallabag-public-OjIINF/report.json` and
synthetic article captures/exports beside it. No real user data was captured.
The repeat dependency gate found zero unexpected runtime advisories, the same
two hash-verified local OTPHP backports, 14 passing regression cases and 16
abandoned packages. The package remains locally maintained **2.7-dev**, not a
supported upstream stable release. No application upgrade was performed here.

The portal integration uses the existing approved-account view, request mailbox,
catalogue privacy/help disclosure and bilingual native-workflow guide:
`/en/guides/save-articles` and `/es/guias/guardar-articulos`. Wallabag is not in
the anonymous/default public-tools view. Its status probe checks only the public
`/login` path; health is still separate from the dated user-task verification.
FreshRSS-to-Wallabag is manual copy/paste, not cross-account synchronization.

Storage Box now includes the encrypted suite's native snapshots; see
`deployment/storagebox/README.md`. Local backup retention remains unchanged.
Deleted content can remain in retained local/off-host backup generations.

## Portal release and rollback — 10 October 2026

Production is deployed, not just prepared. Integration commit `198cc65` builds
`public-utility-portal:0.1.0-wallabag-status-20261010`, image ID
`sha256:1cd1a231965aedac1e6a0d4a74f7be382e22b32f76182b58268bf172ebca26dd`.
The follow-up Compose configuration supplies the exact Wallabag status target;
the ignored `.env` alone does not override Compose's explicit `STATUS_SERVICES`.
Only the portal was recreated. Wallabag and the other application containers
were not restarted or upgraded. There is no required Caddy change.

`node scripts/check-wallabag-portal.mjs https://utilibre.org` passes through the
public edge at 21:01 UTC: accounts/default views, existing request-mail link,
EN/ES guides, 1280px/390px layouts, no-JavaScript Spanish content, metadata and
sitemap, actual 404, and Wallabag operational among 93 status observations.
The public endpoint is `/_portal/status`; legacy `/api/status` is edge-protected.
No outside portal browser requests or runtime errors occurred. Private report:
`/opt/utilibre/reports/wallabag-portal-2a6e7u/result.json`.

Preview and build gates: 118 portal unit tests, 22 configuration-validator tests,
lint/typecheck/build, FOSS/source checks and the existing client budget passed.
Main JavaScript gzip is 196,738 bytes, below the existing 215,000-byte guard.
These checks do not prove search indexing, real-user performance or phone support.

Release settings/evidence are root-private under
`/opt/utilibre/portal-wallabag-status-CiUrMI/`. `previous.env` and
`previous-runtime.json` retain the preceding configuration/image. For a portal
rollback, restore the changed portal settings from that private snapshot, select
`public-utility-portal:0.1.0-404-20261010`, validate configuration and run
`docker compose up -d --no-deps --no-build portal`. Never publish the snapshot or
overwrite later unrelated environment changes. Prior matching integration source
archive/index are preserved in `/opt/utilibre/source-update-P40hTv/`; restore
those only with the corresponding portal rollback. This does not delete reading
libraries, stop daily backups or require rolling Wallabag back to vulnerable code.

## Exact package and security scope

- Upstream: <https://github.com/wallabag/wallabag/tree/496db5b457755bbf7d46f314716c8aad1b80fcfb>,
  unreleased 2.7-dev, MIT. This is **not** a new supported upstream release.
- PHP-FPM image `utilibre-wallabag:496db5b-p1`, immutable ID
  `sha256:377062036d58e98a69df2de531499219703a7b0129d51077cbd56e4a42040c7a`.
- Static web image `utilibre-wallabag-web:496db5b-p1`, immutable ID
  `sha256:720a834f7b667a528d25af60cbcd0603e7d8ebede04d839cced2fecb87858f12`.
  Compose additionally mounts the reviewed `nginx.conf` read-only; that file is
  part of the release, not an optional override.
- Alpine 3.24 / PHP 8.4.26; Nginx unprivileged 1.28; existing Squid 7.7 image
  `sha256:9bc66d80e90a72c29ba89d44447b58bd1faded54b4ecba35b4f7b2b23497c780`.
  Full base digests are in the Dockerfile/Compose. PHP packages are captured by
  the built image ID; rebuilding against Alpine repositories may update them
  and requires new checks and image pins.
- OTPHP 10.0.3 retains the API used by native Scheb 5 MFA. The two-file patch
  backports input validation from [upstream 11.4.3](https://github.com/Spomky-Labs/otphp/releases/tag/11.4.3).
  It fixes GHSA-2jx3-65f3-xr8r and GHSA-g7m4-839x-ch6v without changing OTP
  comparison/generation, falsifying package versions, or disabling MFA.
- Composer still reports two version-based advisories: both matched to verified
  patched file hashes and 14 behavioral cases; zero unexpected runtime findings
  at the dated audit. Sixteen abandoned packages remain. Full frontend build
  tooling has one braces/Stylelint advisory (GHSA-vfj7-8cjw-p6xm); the audited
  browser-runtime dependency set has none. Do not claim a universally clean
  dependency tree or turn this into unattended moving-tag updates.

## Small patches and supported mechanisms

`app-hardening.patch` removes the Sentry bundle/configuration, Matomo rendering
hook and Codecov/notifier build integrations. It enables native MFA CSRF
protection and its documented hidden input, verifies outbound TLS, suppresses
request/error logging, disables public sharing/thumbnails, and uses Symfony's
native progress callback to bound article downloads. It pins the existing
Annotator source and repairs the build lock. `otphp-10-security.patch` is the
separate hash-gated security backport. `custom.css` uses the upstream hook to
hide blocked media placeholders; CSP is the actual network restriction.

No custom authentication, image proxy, synchronization or fetching engine was
introduced. API/OAuth, RSS exports, public sharing, registration, cached article
images and global settings UI are denied at the gateway. Browser reading only;
do not recommend untested native/API clients. Personal export and deletion remain
native. The operator changes global privacy settings through reviewed deployment
configuration, not the blocked global settings screen.

## Data, logs and bounds

The server fetches requested articles and can read their URLs, text, annotations
and saved state. This is **not end-to-end encrypted**. Browser article media and
frames are blocked; image downloading, analytics, remote error reporting and
request logging are off. Exported files can contain original source URLs/content;
another reader may behave differently. App, gateway and proxy container logs use
the `none` driver; the unit discards application output. Native account/session/
library state exists to provide the user's requested feature, not analytics.

No third-party browser HTTP response was observed during the tested clean-profile
login/read/save/export journeys. Requested article retrieval and public DNS
resolution necessarily contact outside infrastructure from the server. No visitor
IP is forwarded into the app or article request. Provider internal retention and
the separate edge's actual configuration remain distinct from these app checks.

- New accounts: operator provisioned only; no registration or shared public account.
  Owner username `admin`, email `admin@utilibre.org`; root-only credentials in
  `/opt/utilibre/pack-secrets/wallabag-owner.json`. Never paste them into reports.
- Persistent SQLite state: `/opt/utilibre/pack-data/wallabag`; UID/GID 4007.
  Libraries persist until native deletion. No automatic archive-retention policy
  or per-user disk quota is claimed. Registration stays closed while capacity
  and supported account provisioning are managed by the operator.
- PHP: two workers, 192 MiB per request, 20-second execution / 25-second worker
  termination. App container 384 MiB / 0.75 CPU; proxy 192 MiB / 0.5 CPU; gateway
  64 MiB / 0.25 CPU. These are ceilings, not concurrency promises.
- Native fetch: 2 MiB article download, 15 seconds, five redirects; proxy only
  public TCP 80/443. IPv6 is disabled for this reader's egress. HTTP request/upload
  maximum 2 MiB; aggregate fetch/import limit six/minute with burst two. Native
  authentication POST limit thirty/minute with burst five. Limiters store an
  application-wide bucket, not IP/UA histories. A 429 means wait before retrying.
- Only DNS and existing SMTP `10.10.1.20:26` are allowed directly from PHP;
  SMTP greeting tested, new email delivery not tested. Caddy alone may reach
  the private 3177 listener. Loopback 33177 is for operator checks.
- Post-test sample: app 94.93 MiB, gateway 2.355 MiB, proxy 9.699 MiB, each 0%
  sampled CPU. It is not a load/capacity benchmark. Host free disk was about
  6.6 GiB after removing only the two generated build dependency directories;
  those can be recreated with the reviewed lockfile. No user data was removed.

## Build, run and rollback

Run from the repository root. `node deployment/pack/wallabag/build.mjs` builds
from the pinned checkout plus patches in a fresh private directory, not live
data. It needs development/build dependencies and more disk than the runtime.
Do not repeatedly rerun it on a nearly full VM. Check new image IDs and update
Compose pins deliberately. `node deployment/pack/wallabag/check-candidate.mjs`
rechecks the source lock, backport and regressions; it does not authorize release.

First setup uses `prepare.mjs` (exclusive secret creation) and `bootstrap.php`
(native installer with in-memory answers). Both refuse existing state; neither
is an upgrade or reset mechanism. Never use upstream default passwords. The
production install is already complete: **do not bootstrap it again**.

After validating a local image pin, restart the whole Wallabag project through its unit.

```sh
systemctl restart utilibre-wallabag.service
```

The unit applies the scoped firewall before Compose starts the services with
their configured local images. If a member exits, systemd restarts the whole
project and reapplies that firewall. Docker auto-restarts are off. Verify the
public login page and the native reading workflow after maintenance.

For a private rehearsal, omit the edge override and use `compose.local-check.yaml`
so upstream absolute asset URLs point to loopback. Never combine that override
with the edge deployment. Restore production origin before public use.

Rollback: `systemctl disable --now utilibre-wallabag.service`. Remove/disable
only this hostname's Caddy block if it has been added. Preserve the SQLite
directory, secret files, encryption key and completed backups. The former stable
2.6.14 image has known advisories: do **not** roll back to it as a public service.
This is a new installation, so safe rollback is withdrawal, not database deletion.

## Verification and recovery

37 native functional tests / 175 assertions, a separate nine-assertion MFA/CSRF
test, and 14 OTP/security cases passed. Final production-image Linux Chromium
checks passed MFA, two-account/anonymous isolation, real owned-page saving,
JSON/TXT/PDF/EPUB exports, blocked media, secure cookies behind HTTPS headers,
aggregate rate limiting and mobile layout. No outside browser HTTP responses,
broken runtime assets or script errors were observed. Physical Windows/Opera,
public TLS, third-party clients and hostile public redirects were not tested.

Nineteen network-boundary cases passed. Oversize HTTPS rejection transferred zero
body bytes. Evidence is retained under `/tmp/utilibre-wallabag-production-3V33Ng/`
and the dependency report named in `docs/service-pack.md`; a fresh test date does
not establish uptime history. Test accounts/articles were removed after checks.

`snapshot.php` uses native SQLite `VACUUM INTO`, streamed through existing
OpenSSL CMS AES-256-GCM encryption. It participates in `utilibre-pack-backup.timer`.
The pack's private-config archive includes secrets and deployment configuration;
its decryption key remains separate but on this VM. Local snapshots are **not**
off-host disaster recovery. Existing pack retention has no automatic deletion:
deleted articles may remain in older encrypted backups until those generations
are retired under an owner-approved policy.

The synthetic snapshot `wallabag-backups/2026-10-09T19-28-58-121Z` passed native
password+MFA login, article read and JSON export after decryption into a disposable
networkless container. The restore script needs the root-private synthetic
fixture manifest, retained separately; it never writes over live data. The fresh
pack snapshot after fixture cleanup also includes the owner account and secrets.
Subsequent generic pack checks verify encrypted SQLite integrity/account presence;
that does not silently renew the dated functional-restore claim.

## Short native-workflow reference

Public portal guides are now deployed at the routes above, alongside the actual
approved-account onboarding. This operator reference is not public registration.

### English: Save an article for later

You need an operator-provided Wallabag account. Open
[Wallabag](https://wallabag.utilibre.org/login), sign in and enter your authenticator
code if enabled. Select **Add a new entry**, paste a public article URL, then
submit it. To try it without personal information, save
`https://utilibre.org/en/`. Open **Unread** and select the saved article. Check
that the text is present; a saved title alone does not mean extraction succeeded.

Use the article's export controls to download JSON for portability, or TXT, PDF
or EPUB for reading. Reopen the downloaded file. Use the native delete control
when you no longer need the saved copy. To read a feed item later without a
Wallabag account, keep using FreshRSS's native favourites. Moving a URL from
FreshRSS to Wallabag is a manual copy/paste, not synchronization.

Utilibre's server retrieves the page and stores a private account library that
operators can access. It is text-first: images/video are not shown. Some websites
refuse extraction, require login or exceed the two-MiB fetch limit; open the
original deliberately if needed. Wait after a 429 error. Deleting your copy
does not erase older backups or files you downloaded. Keep exports private.

### Español: Guardá un artículo para después

Necesitás una cuenta de Wallabag habilitada por la administración. Abrí
[Wallabag](https://wallabag.utilibre.org/login), iniciá sesión e ingresá el código
de tu autenticador si lo activaste. Elegí **Add a new entry** si la interfaz está
en inglés, pegá la dirección de un artículo público y enviála. Para practicar
sin datos personales, guardá `https://utilibre.org/en/`. Abrí **Unread** y elegí
el artículo guardado. Comprobá que aparezca el texto: guardar el título no prueba
que la extracción haya funcionado.

Usá los controles de exportación del artículo para descargar JSON como copia
portable, o TXT, PDF o EPUB para leer. Volvé a abrir el archivo descargado. Usá
el control de eliminación cuando ya no necesités esa copia. Si no tenés cuenta
de Wallabag, podés seguir usando los favoritos nativos de FreshRSS. Pasar una
dirección de FreshRSS a Wallabag es copiar y pegar, no sincronización.

El servidor de Utilibre obtiene la página y guarda una biblioteca privada de tu
cuenta que la administración puede leer. La lectura es de texto: no se muestran
imágenes ni videos. Algunos sitios rechazan la extracción, piden iniciar sesión
o superan el límite de dos MiB; abrí el original de forma consciente si lo necesitás.
Si aparece un error 429, esperá antes de reintentar. Eliminar tu copia no borra
respaldos anteriores ni archivos que descargaste. Mantené tus exportaciones privadas.
