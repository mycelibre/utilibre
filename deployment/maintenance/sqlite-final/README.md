# SQLite Bookworm security backport

Scope: CVE-2025-7458 in the OS `libsqlite3-0` package (Kuma, RSS-Bridge,
Gathio DocumentDB) and Kuma's `sqlite3` CLI. This is not a database-engine
upgrade or a replacement of Kuma's separately compiled Node SQLite module.
Python and Apprise remain installed.

Released 11 October 2026, 22:54 UTC: Kuma and RSS-Bridge. Their exact running
images, native health, local/public entry pages and access boundaries passed.
Kuma's public dashboard/setup/Socket.IO routes remain blocked. RSS-Bridge's
private-address/metadata/IPv6 probes remain blocked by its existing firewall.
Gathio's candidate passed native checks but is handed to the coordinating
maintainer for a separate compatible AOM-library layer before release.

Kuma also receives the official Debian `python3-jwt` **2.15.1-1** package
already authenticated through the signed isolated Debian indexes in
`../host-final/`. Its SHA-256 is pinned in `build.mjs`. This single pure-Python
package requires only `python3:any`; no distribution or Python upgrade is
performed. HMAC/RSA/PSS/ECDSA round trips, wrong-key/algorithm/expiry/empty-key
denials and the native Apprise parser passed without sending notifications.

## Evidence and rebuild

Reviewed 2026-10-11. Debian still marks Bookworm `3.40.1-2+deb12u2`
vulnerable, with no DSA planned. Its [tracker](https://security-tracker.debian.org/tracker/CVE-2025-7458)
links SQLite's [fix](https://sqlite.org/src/info/12ad822d9b827777).
The official [GitHub mirror commit](https://github.com/sqlite/sqlite/commit/b816ca9994e03a8bc829b49452b8158a731e81a9)
adds four lines to `src/where.c` and regression cases `distinct.test` 10.1–10.5.
Only these two files are taken from the pinned patch; Fossil manifest changes
are not copied into the older Debian release.

`prepare.sh` authenticates the exact Debian source through apt's signed
source index and verifies the signed `.dsc` using Debian's developer keyring.
The observed signer is `7D887DC8BA7BBBA7B835E3BADCE310E7864CC8BF`
(Laszlo Boszormenyi). `patch.mjs` checks the official patch's SHA-256, registers
it as a Debian quilt patch and records local version
`3.40.1-2+deb12u2+utilibre1`. `debian/rules`, architecture, hardening settings,
feature flags and library SONAME remain the existing Debian implementation.

Run `node deployment/maintenance/sqlite-final/build.mjs` as the existing
maintenance operator. It uses the already-present, digest-pinned Bookworm
builder with one CPU, 2 GiB RAM and memory-backed build files. It requires
8.6 GiB free initially, preserving an 8 GiB recovery floor. Build prerequisites
are installed only in a disposable builder, not on the host or in apps.
The complete Debian source archives, patch, source package, package hashes,
build info and exact builder package inventory are retained privately under
the existing maintenance artifact directory for source publication/rebuild.
No credentials or user data are inputs.

The original Debian binary package target is used without changing build
flags. SQLite's native `testfixture test/distinct.test` is run afterward,
including all five added regressions. This is a focused test, not the entire
upstream test suite. `check.mjs` then checks the actual installed dynamic
library independently, verifies matching compile options and unchanged app
bytes/configuration, and exercises synthetic native application flows.
Run it only after `build.json` exists. Production data is never mounted.

Observed gates: **87/87** native DISTINCT tests; all five exact regression SQL
statements on each installed shared library; unchanged SONAME and **1,389**
exported symbols; unchanged compile options and application bytes. Native
SQLite backup/restore/integrity passed, as did Kuma setup/login and Python
SQLite backup, RSS-Bridge PHP SQLite/homepage, and DocumentDB BSON storage,
restricted-role permissions and logical dump/restore. No blanket browser,
connector, notification-delivery or sustained-load coverage is claimed.

The test-runner-only `USE_AMALGAMATION=1` switch avoids this upstream release's
duplicate `fts3_term.c` symbols in the non-amalgamation test target. It does not
change Debian's production build. Installed `.deb` libraries are separately
tested with a dynamically linked native probe.

## Release and rollback boundary

`images.json` freezes the three reviewed parent images. A parent-image change
requires explicit review/rebasing, not tag mutation. The image wrapper installs
proper Debian packages and restores each original user. It does not alter
application code, database files, access settings or service networking.

Build/check scripts do not deploy. `release.mjs` was separately authorized for
Kuma/RSS-Bridge only, after the native gates, a fresh native Kuma recovery backup
where appropriate, and a verified image-only configuration diff. Recreate only
the affected app/database using its established service/guard process; check
exact image, health and the native/public entry point. Roll back to the frozen
old image through the same process if a gate fails. No SQL migration is needed.

Initial SQLite-only stage/release pins (historical; later layers below preserve
the exact patched SQLite payload):

- Kuma `utilibre-kuma:2.5.6-sqlite-security-20261011`, image
  `sha256:9d1c2c3e9cc58cdf6c130af004d54fd459ecee5ab834aca663dd1a886316419e`.
- RSS-Bridge `utilibre-rssbridge:2025-08-05-sqlite-security-20261011`, image
  `sha256:f96f0d1b24c93254f367dcc3dd96dd5f3b456668f9a65337eb1bb2e43eb08f46`.
- Initially staged Gathio `utilibre-gathio-documentdb:17.11-0.107.0-sqlite-security-20261011`,
  image `sha256:6d370f60be2c84f5ea6c44fb2e475da18f4f97af6bdc6c234aa2a0cdfd8b04ef`.

Final production state at 23:14 UTC:

- Kuma remains on the SQLite/PyJWT image above, healthy and native-gated.
- RSS-Bridge now uses `utilibre-rssbridge:2025-08-05-xml-security-20261011`,
  image `sha256:89dd1b4e0ffa64583a1429825f5e797d1cacf4ea79d2090da3a73edbc49907cd`.
- Gathio deployed the SQLite plus signed AOM layer, then the separately native
  tested XML layer: `utilibre-gathio-documentdb:17.11-0.107.0-xml-security-20261011`,
  image `sha256:95ee3337a58fff0a0430840754b91c547f57bfa806e71b8721d5815bf6985a3b`.

The exact native restore, library and release evidence is retained in
`/var/lib/utilibre-maintenance/aom-final-20261011/` and
`/var/lib/utilibre-maintenance/xml-final-20261011/`. See the adjacent
[XML repair notes](../xml-final/README.md) for final native gates and rollback.
The Gathio recovery tester explicitly accepts the exact final XML image ID;
no database-engine or schema change is involved.

Vendor scanners may continue to report this CVE because Debian has no fixed
Bookworm version and cannot know this local patch. Do not suppress the package
or vulnerability family. Any remediation attestation must bind only this CVE
to the final image ID, exact patched package/library hashes, signed source,
patch and successful native test receipt. Keep raw scan evidence visible.
The two HIGH SQLite findings `CVE-2026-11822` and `CVE-2026-11824`, and other
unrelated findings, are not fixed or excluded by this four-line backport.

Exact patched shared-library SHA-256:
`f4b32d83fadc4787cabff8a115e4aca3ac808efe9d9521b9630f1d8815f129b5`.
Library `.deb`: `b15fa9c056fbf9143c1500c44f9c9fd1548faa1b63bc3b786334bac45c7f820f`.
CLI `.deb`: `857f3ae8ab9b3fbe5871f87622c03d87a1ff54c30cd559520633aedda942f054`.
Applied quilt patch: `e1a48c50ad0129123a75d6a050561bd2a5c48c74c52aaa044eb3c7b15c229b87`.

Private build, native-check, raw-scan and release receipts are retained together
in `/var/lib/utilibre-maintenance/sqlite-final-20261011/`. The private native
backup path is in `release.json`, not in public documentation. The disposable
compiler and all synthetic test containers were removed. No user content was
deleted or migrated.

## December 22, 2026 FTS5 repair trials

This is an isolated source and package replay. It grants no rollout or
scanner disposition. The two Debian records link the upstream revisions
for [CVE-2026-154739](https://security-tracker.debian.org/tracker/CVE-2026-154739)
and [CVE-2026-154740](https://security-tracker.debian.org/tracker/CVE-2026-154740).
Use the official mirror patches for
[2f98790](https://github.com/sqlite/sqlite/commit/2f98790dd224128726c92a5771334d50fbab5f3a)
and [2e21a28](https://github.com/sqlite/sqlite/commit/2e21a28e8d6f579abceae3e995797a866e83356e).
The recipe takes only the C and header changes. It adjusts one unchanged
context line to match 3.54.1 and requires exact digests of all five
resulting files. Upstream manifests and test inputs are excluded.

The base is Debian SQLite 3.54.1-2, with three different sets of compile
options in use. The original signed-index records are in the private
maintenance directories `penpot-native-libraries-20261207-17xZDb/signed-candidate-sources.json`
and `bookworm-native-apps-20261207-UxRRBX/proof/signed-sources.json`.
Both match the four pinned source files. The isolated SDKs do not have
the uploader's key for a separate inline .dsc verification. Always check
the digests against authenticated source metadata before replay.

### Offline replay on the maintenance host

Use a fresh private directory under `/var/tmp/codex/<task>-<date>/`.
Run one profile at a time. Check available memory before each compile.
Use the retained local image IDs in `trial-fts5.sh`. Nothing is pulled.
Stage the following inputs as read-only, readable by UID 65534 inside
the sandbox. Keep the top-level task directory private.

* `inputs/` holds the four Debian source files listed in `build-fts5.sh`,
  both patches named by full commit ID with a .patch extension, and the
  previous build rules. For `bookworm.rules` use the retained
  `bookworm-native-apps-20261207-UxRRBX/build/sqlite3/prior-bookworm.rules`.
  For `trixie.rules` use
  `continuous-backlog-20261207-nBjAZD/host-sqlite/build/original.rules`.
  The `debian` profile uses the rules inside the Debian source package.
* `pins/` holds the original, individually verified package archives
  under the names `bookworm.deb`, `trixie.deb`, `debian.deb` and `cli.deb`.
  Verify every archive against `PINS` in `package-fts5.py`. The CLI
  package belongs to the Bookworm variant only.

From the repository root set `root` to the prepared scratch directory,
`profile` to one of the three profile names and `image` to the
corresponding local SQLite builder ID.

```bash
set -eu
free -g
test "$(free -g | awk '/^Mem:/{ print $7 }')" -ge 12
recipe=$PWD/deployment/maintenance/sqlite-final
mkdir "$root/$profile"
chown 65534:65534 "$root/$profile"
docker run --rm --pull=never --network=none --user=65534:65534 \
  --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  --pids-limit=96 --cpus=2 --memory=2g -w /work \
  -v "$root/inputs:/inputs:ro" -v "$root/$profile:/work" \
  -v "$recipe:/recipe:ro" --entrypoint bash "$image" \
  /recipe/build-fts5.sh "$profile"
bash "$recipe/trial-fts5.sh" "$root" "$profile"
```

Archive the receipts, package hashes and numbered results outside scratch
before cleaning up. The trial verifies the library's exported symbols,
ELF dependencies, GLIBC floor, hardening, enabled functions and exact
loaded bytes. Four processes exercise old, candidate, rollback and
candidate again on the same fictional WAL database. Each checks ordinary
FTS3-compatible FTS4 and FTS5 operations, spatial indexes, backups and
integrity. The Bookworm CLI gets a separate compile-option comparison.
The remaining shell advisory CVE-2026-119586 needs separate handling.

### Reviewing the application images

Use the existing `Dockerfile.debian-runtime-refresh` with the exact staged
shadow image as `BASE_IMAGE` and its original user as `RUNTIME_USER`.
Use a fresh context containing only `packages/` with the verified
`debian` library archive and its `SHA256SUMS`. Build with no network
and no pull. Check the original shadow comparison first. For the new
layer compare complete, current, offline image assessments using the
same pinned snapshot and the repository assessment adapter.

```bash
cd deployment/maintenance/sqlite-final
python3 -IB check_fts5_pair.py "$role" "$before/assessment.json" "$after/assessment.json"
python3 -m unittest -q
```

The pair check validates the parent config, layer ancestry and the exact
multiset of findings. It fails on new entries, unexpected removals or
missing FTS5 coverage. Revalidate each image before use. Keep the stored
data and service rollback procedure separate.

The December 22 release installed the combined shadow and SQLite repairs
on Family Chess, Beaver Habit Tracker, TRIP and LiberaForms. For 13ft,
Unfurl, Priviblur and BreezeWiki the pair starts at the shadow build
already in service. Those four SQLite candidates remain offline.

### Checking the installed library

On the application host run this from the repository root.

```bash
python3 -IB deployment/maintenance/sqlite-final/check_loaded_fts5.py
```

This read-only check covers the four released image IDs. It checks the
package stanza, read-only root, mount overrides, library digest and SONAME
link. It compares process mappings to the device and inode of that library.
LiberaForms uses PostgreSQL, so zero SQLite mappings are allowed there.
The other three services must have loaded the reviewed library. A changed
image, deleted mapping, replaced file or unstable process list fails the
check. Repeat after startup settles if the process list changed.

The distribution scanner still reports both FTS5 advisories on the patched
package. Match the source and build receipts, paired assessments and
runtime measurements before recording any time-limited review. Neither
command writes a decision or approves a deployment. Reassess bundled
copies and the SQLite shell independently.

The four additional reader pins are opt-in. After an individually
authorized release, check just that service, for example with
`python3 -IB deployment/maintenance/sqlite-final/check_loaded_fts5.py --reader utilibre-13ft-app-1`.
Use `--readers` once all four have moved. Both modes reject the earlier
image IDs. A reader can be idle without SQLite mapped. The report
distinguishes `installed-only` from `mapped`, and validates every mapping
it finds. Neither observation alone establishes that an advisory is fixed.
The default command still covers the original four applications.

### December 22 extended staging

[The staging inventory](inputs.json) pins 18 additional parent and
candidate images for 22 running roles. Each entry separates the image ID
from the Linux amd64 configuration digest reported by the scanner. The
profiles include both binary digests and the exact replacement package
archive. Eight images use the Debian profile, seven use Trixie and three
use Bookworm. The Bookworm image for the internal Uptime Kuma instance
also includes the matching `sqlite3` shell.

Grist and Kuma start from their staged semver updates. Check those
updates separately before comparing the SQLite layer. The other 16
parents are the images in service at the time of staging. Use the
offline package installation above for images with a package manager.

The Radicale and TURN images have no package installer. For those two,
verify the existing library, symlink, copyright and package file list
against the authenticated inputs. Extract the pinned package outside
the image. Copy only the replacement library, the package checksums for
the retained files and the existing dpkg status file with the new
`Version` and `Installed-Size` fields for `libsqlite3-0`. Verify the
three changed paths against the parent filesystem. Keep the symlink,
copyright, file ownership and runtime configuration unchanged.

Run the comparison from the repository root with a role from the
inventory and two assessment directories from the same scanner snapshot.
Each must contain its matching raw report.

```bash
python3 -IB deployment/maintenance/sqlite-final/check_fts5_pair.py \
  calendar-radicale "$before/assessment.json" "$after/assessment.json"
python3 -B -m unittest discover -s deployment/maintenance/sqlite-final
```

The checker verifies the exact configuration digests, runtime settings
and layer order. Both FTS5 advisories must appear for each changed
package. All changed scanner rows must match one for one after replacing
only the expected package version. This includes duplicate findings.
Penpot's frontend also reports a separate 3.46.1 package version. Its
matches must remain unchanged.

The tests cover the extracted library and shell builds. Before replacing
a service, test its startup, application behavior, recovery and rollback
with the exact candidate. Check the deployed library and any separate
bundled copies. Reassess decisions tied to the previous image. The
staging inventory grants no deployment or review approval.
