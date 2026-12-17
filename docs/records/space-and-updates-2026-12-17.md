# Disk recovery and overdue package review, 17 December 2026

The 10:29 UTC assessment predates the reboot. Only the [Opengist gateway
configuration](#opengist-gateway-release) changed in production during this follow-up.
At 14:52 UTC, 325 of 2,874 pending package/target records were past their
review date. These counts describe the saved assessment. None were suppressed
or closed by this work.

| Overdue records | Evidence | Next check |
| ---: | --- | --- |
| 56 | The VM booted Debian 6.12.122-1, the exact version named by the previous kernel report. | Confirm against the new boot in the next scheduled assessment. |
| 145 | The previous report had no fixed version. Specific earlier conditions still hold on the new boot. | Reassess applicability. Retain the critical CVE-2026-143060 for review. |
| 109 | No recorded fix and insufficient matching evidence on the new boot. | Check current Debian dispositions and obtain a fresh review. |
| 3 | Grist's [dependency changes](../../deployment/grist/js-dependencies/BUILD.md) replace decompress and update image-size. | The full build and import tests passed. Check Python isolation and final packaging. |
| 2 | Rallly's web workspace excludes the documentation CLI and its extract-zip dependency. | The build and web unit tests passed. Exercise poll creation, voting and sign-in on an isolated instance. |
| 9 | Offline Gathio and GotHub trials replace six Alpine package instances. Gathio also updates glob and i18next and removes request. | Local gateway and application trials passed. Check provider integration, source and release evidence. |
| 1 | Gathio's MongoDB driver still identifies as 4.17.2. All 315 package files matched the reviewed backport in both images. | Review the backport independently or migrate the compatible driver and Mongoose together. Keep CVE-2026-126837 open. |

The Opengist advisories are separate. The [1.16.0 security release](https://github.com/thomiceli/opengist/releases/tag/v1.16.0)
addresses 13 of the 18 advisories under review. The other five list older fixed
versions. Production still uses 1.15.2. Do not use the historical Go activation
scripts to promote these trials.

The read-only [kernel comparison](../../deployment/maintenance/compare-kernel-review.mjs)
requires the original root-owned evidence, the reviewed image and the same
queue snapshot. Run `node deployment/maintenance/compare-kernel-review.mjs`
from the checkout on the reviewed host. Redirect stdout to protected storage.
It compares prior evidence and checks runtime conditions twice without inserting
modules or changing any decisions. The two configurations differ only in the
version heading. Of the 145 observations, 103 match previously excluded build
options, 16 concern other architectures, 25 match module policy and one
matches core output policy. The CIFS observation relies on its netfs dependency.
For [CVE-2026-143060](https://security-tracker.debian.org/tracker/CVE-2026-143060),
ksmbd was unloaded, ordinary module loading was blocked, and no TCP listeners
on 139 or 445 were present in the host namespace. Privileged loading remains
possible. The comparison does not establish a vendor fix or issue a waiver.

## Opengist preparation

**Do not promote the original 1.16.0 staging tag.** Manifest
`b8646df5adfbe3ff11cafea8f030bebff3326ec1ca6928585b0dee33714cf657`
returned HTTP 500 when a fictional user with two-factor authentication
deleted their account. SQLite still referenced that user from the TOTP
table. The [correction](../../deployment/maintenance/go-leaf-final/patches/opengist-account-cleanup-1.16.patch)
removes that user's enrollment in the same transaction. The schema is
unchanged. The replacement is an offline candidate awaiting review.

Use a disposable, unprivileged Linux amd64 worker without credentials, mounts
from the deployment or a container socket. Use disk-backed scratch under
`/var/tmp/codex/`, one build at a time, at least 8 GiB available memory,
and a 9 minute worker timeout. Keep module, build and temporary caches there.
Fetch inputs separately with HTTPS, a 70 second timeout per file and the
following SHA-256 pins.

| File | Source | SHA-256 |
| --- | --- | --- |
| src.tgz | [Opengist commit 272e300a](https://codeload.github.com/thomiceli/opengist/tar.gz/272e300a6fd6a64bf0bd26607c7cc6bb6307f063) | `fdf464bda2b8f45313ac5b0b4cedffee36308aaf7792fe9c2fd0a1e7b2bfb05c` |
| webdist.tgz | [Release web assets](https://github.com/thomiceli/opengist/releases/download/v1.16.0/opengist1.16.0-webdist.tar.gz) | `13af439f5c7da34b6e62d492ee321885bc12dee338a2bfcd2818e431e544702a` |
| Go | [Go 1.27.5](https://go.dev/dl/go1.27.5.linux-amd64.tar.gz) | `174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91` |

Use the [build adapter](../../deployment/maintenance/go-leaf-final/build-opengist-1.16.sh)
as follows. Set `tools` to the absolute path of the checkout's
`deployment/maintenance/go-leaf-final` directory. Run from a new scratch
directory containing the two input archives. Use only the controlled fetch
worker for the module download (proxy.golang.org, its storage redirect and
the Go checksum service). Keep checksum verification on.

```sh
"$tools/build-opengist-1.16.sh" --account-cleanup prepare src.tgz webdist.tgz prepared
(cd prepared && GOTOOLCHAIN=local GOPROXY=https://proxy.golang.org go mod download)
```

With only loopback available, use the same verified module cache, original
archives and a fresh output directory. Set `prior` to the absolute path of
the original /app/opengist/opengist executable from the reviewed parent.
Use Python 3.11+ with requests, cryptography and Git. Run each fixture with
a 110 second timeout. The build adapter checks the patch, the exact source
before and after patching, and the resulting binary. The archive replay
recipe is `opengist-account-cleanup-1-16`.

```sh
"$tools/build-opengist-1.16.sh" --account-cleanup build src.tgz webdist.tgz replay
timeout 110 python3 -IB "$tools/check-opengist.py" --account-cleanup \
  --isolated-binary "$PWD/replay/opengist" --output "$PWD/native.json"
timeout 110 python3 -IB "$tools/check-opengist.py" --account-cleanup \
  --isolated-binary "$PWD/replay/opengist" --upgrade-from "$prior" --output "$PWD/upgrade.json"
```

The adapter preserves x/net v0.64.0 and x/crypto v0.60.0. Two builds produced
identical binaries. Both the empty SQLite trial and the synthetic 1.15.2
upgrade passed. The upgrade checks public, unlisted and private snippets, full
links, permissions, history, ZIP, Git clone and push, POST logout and
deletion. It checks expiry cleanup at startup and anonymous search after
an index rebuild. It restores a cold synthetic backup with 1.15.2 and
checks SQLite, all three visibilities, the expired row and Git access.
Both trials passed again using the executable extracted from the replacement
image. Git clone and push worked with a token after enabling MFA. Deleting
the other user preserved the owner's enrollment. After signing in with
MFA and deleting the owner, the fixture found no remaining accounts,
enrollments or foreign key errors.

The December 17 backup also passed an isolated restore with the corrected
executable. SQLite integrity and foreign keys, account and snippet counts
and administrative settings passed on 1.15.2, on the replacement and on
1.15.2 reopening the upgraded copy. A separate cold restore passed. Both
fresh and persistent gateway connections worked. The snapshot contained
no Git repositories, so the Git workflow and all three visibilities were
verified using synthetic data.

### Source and gateway replay

Generate the private source offer twice in fresh directories. The two
corrected archives matched SHA-256 `a13ded86000dce5cf2d40fd13865da24a25fe11adeb8bd8e4d7ac4ea8206a766`.
The bundle includes the original archives, source, release assets, license,
updated module files, patch and adapter. Publication still needs review.
Rebuilding from the extracted offer with the verified module cache produced
the packaged executable byte for byte. Preparation rejected an altered patch.
Only for historical replay, use commit `5cfc5720b803f076f6677d2f6daafd8966192484`
for the original offer `cb4d93b1b86a59db30c146c008de03e8877dedf6679f86e8521f6421925c6dec`.

```sh
"$tools/build-opengist-1.16.sh" --account-cleanup source src.tgz webdist.tgz replay offer1
"$tools/build-opengist-1.16.sh" --account-cleanup source src.tgz webdist.tgz replay offer2
cmp offer1/source.tar.gz offer2/source.tar.gz
```

For the additional [browser test](../../deployment/maintenance/go-leaf-final/check-opengist-oidc.py),
unpack these Linux amd64 manifests with umoci into the named directories.

| Directory | Manifest SHA-256 |
| --- | --- |
| old-unpacked | `bb04543edfbe1710848b0983679059c0babdab3ba4c8a1f9cc02b0726b86e914` |
| multi-unpacked | `5ba99661b5026d653da393eaa51f33a7b457eb0e3a53d7d7ee7f1882a44f1767` |
| gateway-unpacked | `9b1bbf17897fa86766f980b8ef99a0e171cbce3be58afca4d490e9ca7ff946cf` |

Use PyJWT, cryptography, requests, Node 24, Playwright 1.62.1 and Chromium
151.0.7922.34 at `kit/browser/chrome-headless-shell` relative to the working
directory. Preserve the deployment tree around the fixture. Provide a writable
disk-backed /var/tmp/codex inside the unprivileged loopback-only worker.
Run `timeout 165 python3 -IB "$tools/check-opengist-oidc.py" --account-cleanup`.
The fixture uses the reviewed nginx and site configuration with temporary
paths and loopback endpoints. A fictional issuer handled three PKCE logins.
English enrollment and Spanish return preserved one unprivileged user,
the disabled local form, settings, portal links and POST logout. No unexpected
browser destinations, rate limiting or JavaScript errors were observed.
The sole sign-in method remained linked after an unlink request and a
third login succeeded. Public TLS and the real provider remain unverified.

## Opengist gateway release

At startup the Opengist gateway exited when the Compose service name
was temporarily unavailable. The old configuration reproduced this failure
in isolation. The new configuration uses Docker's embedded resolver with
a ten-second cache and a fixed upstream name, as in the Rallly gateway.
Client request data never selects the upstream. A request made before
the application is ready can still receive a temporary 502.

In the same isolated worker as the browser test, use
`timeout 45 python3 -IB "$tools/check-opengist-gateway.py"` with the
unpacked gateway. Its loopback fixture first withholds the DNS record,
then answers with two successive backend addresses. A single worker
must recover, refresh its cached address and preserve the original
request path and query. The test contacts no external DNS service.

The December 17 16:29 UTC deployment changed only the mounted
[nginx configuration](../../deployment/community/opengist/nginx.conf).
The configuration test passed before and after the graceful reload.
All 16 workers were replaced. The master, container identity and
restart count stayed the same. The existing Opengist 1.15.2 application
continued to report healthy. The offline sign-in and restore rehearsals
passed again. Public HTTPS and the live identity provider remain unverified.

For a rollback, verify the mounted file still matches the released digest
`ad09bdf084daf6ef4ce92216d449a1f6a2c77c73ba3e73243e8f380f770585a0`.
Use the protected configuration copy from before the reload, which matches
commit `1eb24ba25b2b8306ae0cdacdc5f591f4eef2aa37`. Preserve the inode of the
single-file bind mount. Check the restored file inside the gateway with
`nginx -t`, then use `nginx -s reload` there and verify worker replacement.
The previous configuration requires the backend name to resolve at reload.

## Image trials

Use the [Alpine package pins](../../deployment/maintenance/alpine-final/busybox-plan.sh)
and the [prior trial instructions](maintenance-2026-12-17.md). Start from
one single-platform OCI layout tagged `candidate` per application. Parent,
added layer and final manifest hashes are checked by
[package-trials.sh](../../deployment/maintenance/alpine-final/package-trials.sh).
Use Debian umoci 0.6.0+ds-1~bpo13+1, amd64 package SHA-256
`f8e43df7ca4ab8ada6ef4d38f4105f08418f1d5b71010740bc6e99ba8d4b1cfc`.

| Application | Input | BusyBox, busybox-binsh and ssl_client |
| --- | --- | --- |
| Opengist | Linux amd64 member of index `b20839d639ec4efe85fb9ff7b1052a486663915d7fcf81f995d44df08ebcea0d` | Alpine 3.24, 1.37.0-r34 |
| Gathio | [Rehearsal](follow-up-2026-12-16.md) tar SHA-256 `b4b298fa2ce5206406611a936f647e5b9dfb92baeedd21a44ffc4eeea583c6e3` | Alpine 3.24, 1.37.0-r34 |
| GotHub | December 16 trial tar SHA-256 `b23ec6df2d5fb0fdfb06bbec118af7a71ab908317bb4a8f91399ebdc456a8012` | Alpine 3.23, 1.37.0-r33 |

1. Unpack a copy with `umoci unpack --rootless`. Inside the disposable
   root as UID 65534, supply just the reviewed packages under /pkgs.
   For Opengist include the already installed libexpat 2.11.0-r0 to
   reconcile its world pin. Run `apk --no-network verify /pkgs/*.apk` and
   `apk --no-network --repositories-file /dev/null --no-cache --simulate add --upgrade /pkgs/*.apk`.
   Stop unless only the three named packages upgrade. Within that disposable
   root only, use the same command replacing `--simulate` with
   `--no-scripts --no-commit-hooks --usermode`.
2. For Opengist install the verified executable over /app/opengist/opengist
   at mode 0755 in that copy. From the outer isolated worker run
   `package-trials.sh APP LAYOUT UPDATED_ROOT NEW_DIRECTORY` with app
   `opengist-account-cleanup`, `gathio` or `gothub`. The output directory must be new under
   /var/tmp/codex. Retain the private candidate.oci.tar and its checksum.
3. Re-unpack and compare the old layers, runtime config, health check, APK
   world and installed versions. The Opengist packaging step restores the
   Docker health check dropped by umoci. Repeat the fixture on the packaged
   executable. The other trials covered Gathio's check-runtime.mjs and
   entry point syntax, and GotHub's CLI startup. All three archived images
   reproduced byte for byte.

The final Gathio trial also passed 17 upstream tests, event creation and editing,
image upload, calendar export and import, and reopening both events after
a synthetic restore. The [runtime check](../../deployment/maintenance/gathio-js-20261216/check-runtime.mjs)
hashes sorted relative paths and file digests from the original 306 files and
nine reviewed replacements. It rejects links, extra files and changed content.
GotHub served its homepage and About through the test gateway with gzip
and identity encoding. Both browser trials used 390 and 1280 pixel viewports.
No remote repository or file was retrieved.

## Rallly web workspace

Use a fresh copy of the retained 4.15.4 source-lock archive
(`255274d9f1351b6bde1a9d8d56f0246fc559baf58fb468ffa54892263340636c`).
In an unprivileged offline worker run
`sh "$rallly/build-in-container.sh" --prepare rallly.tgz poll` with rallly
set to the [overlay directory](../../deployment/maintenance/node-runtime-20261207/rallly/).
It checks the archive, applies both manifests, the workspace and lock, and
uses Git to apply the [Better Auth adapter](../../deployment/maintenance/node-runtime-20261207/rallly/better-auth-1.7.patch).
The regular build checks these inputs and the five patched files again.
The docs remain available outside the web workspace.

The earlier lock-only test missed a broken login import, incompatible
database adapter and mismatch with the packaged Prisma CLI. Keep the
Kysely adapter on Better Auth 1.7.7 and the Prisma components on 7.10.0.
Both OIDC buttons use the social provider API. The registered callback URL
stays unchanged. Optional secondary storage now requires atomic get-and-delete
and fixed-window increment operations.

Use the prepared root, Node 24.22.3 and pnpm 10.28.0. Stage the frozen
packages and Prisma schema engine separately. The amd64 Debian OpenSSL 3
engine for commit `0edf323efd1d98336f3f0a68684b56f689b900d3` had uncompressed
SHA-256 `29557c21d47da6f1695ec1a747cb6c607dade5e44e8b3e4fa687bd4dc226956d`.
Set `PRISMA_SCHEMA_ENGINE_BINARY` to that verified file. Use a worker with
networking disabled and no application data or provider settings.

```sh
set -eu
pnpm install --offline --prod=false --ignore-scripts --frozen-lockfile
pnpm db:generate
export NEXT_PUBLIC_APP_VERSION=4.15.4 SKIP_ENV_VALIDATION=1 API_BASE_URL=
SECRET_PASSWORD=$(node -p 'require("node:crypto").randomBytes(42).toString("base64url")')
export SECRET_PASSWORD
unset NEXT_PUBLIC_SELF_HOSTED
pnpm --filter @rallly/web exec vitest run --maxWorkers=2
export NEXT_PUBLIC_SELF_HOSTED=true
pnpm --filter @rallly/web exec vitest run src/features/billing/utils.test.ts
pnpm --filter @rallly/web exec tsc --noEmit --pretty false
pnpm build
node --test "$rallly/check-build.mjs"
```

The default 753 tests include hosted billing assumptions. Forcing self-hosted
mode across the suite broke six such expectations. The dedicated billing
test covers both modes. Keep the separate type check because Next skips it.
The two additional checks exercise the compiled redirect and a local client
with a simulated transport. Validate real provider routing, storage behavior,
poll creation and voting in approved staging. Check the final image includes
the required CLI and production dependencies before requesting approval.

## Release boundaries

The original Opengist, GotHub and Gathio image candidates were preloaded locally
under separate staging tags. Each manifest, layer list and runtime
configuration matched the trial. A Compose comparison confirmed that
only the intended service image would change. None of the three images
was activated. The corrected Opengist image supersedes the preloaded
Opengist candidate. It remains outside Docker. Two packaging runs produced
the same archive SHA-256 `249458fe6009ba298893617352256fd47741e6791759f85a65497b7db63a9ba9`
with executable SHA-256 `9d45f4903635d958678b5b3078429660da37b4b72c43b4a7a6cce3b562393c6c`.
The available assessments cover the earlier images.
Keep the current deployment pins. Before rollout, verify the
exact candidate, source offer and assessment, gateway behavior, resource
headroom and a restorable backup of both SQLite and Git data. Test the
real identity integration in approved staging. Recheck the backup and
confirm expected retention before startup expiry cleanup.
An image downgrade alone cannot restore removed data. Follow the established
service-specific approval and rollback process.

The disk intervention removed only reviewed cache entries and unreferenced
SearXNG images outside retention. Backups, persistent data, rollback images,
the active assessment database and the decision ledger were retained.
