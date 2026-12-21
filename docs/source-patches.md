# Persistent source adaptations, reviewed 9 October 2026

## Security maintenance follow-up, 12 October

The patch-file counts below are dated historical snapshots, not a current
inventory of all native security repairs. The current release record is in
[the operator queue](work-queue.md); its linked `deployment/maintenance/`
recipes record exact package/source pins, preserved vendor fixes, regression
checks, application checks, corresponding-source offers and rollback identities.
Some repairs use unchanged upstream packages; others rebuild a compatible
native package. Neither can safely be replaced by a generic moving image tag.

`scripts/maintenance-update-policy.py` inventories actual running images and
installed host packages. The existing unattended-upgrade guard protects native
repairs, including locally suffixed packages and explicitly reviewed vendor
packages. Generic update helpers remain review-only except the existing guarded
SearXNG updater. Manual administrative commands can still overwrite a repair;
this is not a universal package-manager lock.

For the next version, reproduce each applicable regression on the candidate,
check that earlier privacy and security adaptations remain, then run its native
user journey. Retire a local patch only when upstream's replacement passes those
checks. Keep dependencies' findings separate from application-advisory decisions.
The exact-image review expires and reopens on relevant change; a successful
scan or a newer version string alone cannot clear an unresolved caller issue.

Prefer native configuration and the application's own account, invitation,
encryption and export features. The portal presents these features; it does not
implement another identity store or permission system.

[`deployment/source-patches.json`](../deployment/source-patches.json) is the
historical source-patch ledger. Its dated checkpoints below are not the current
count. On 14 October it contains 89 entries, after reconciling six already
documented fixes missing from the old ledger. The offline audit verifies all 89
against locked baseline/output trees and file hashes in disposable Git object
stores, with source worktrees and indexes untouched. See [repeatable repair maintenance](maintenance-replay.md)
for the stricter approved-recipe coverage, behavioral gates, and remaining gaps.
Patch reconstruction does not verify every runtime path, dependency advisory,
or upstream license decision.

The companion `deployment/maintenance/source-replay-extra.v1.json` now accounts
for all 24 other tracked patches against exact archives/vendor sources: 23
replay successfully across 18 recipes, and a superseded Whisper experiment is
not replayed. Grist's stale source companion was explicitly corrected against
the same pinned source; it now has full-context application, exact compiler
correspondence and separate native API regression evidence.
All 113 tracked patch files therefore have a disposition; this is not blanket
approval of 113 fixes. Source replay and native image tests remain separate
evidence. The replay guide documents portable artifact caching,
namespace isolation, 14 regression adapters, four native-image checks and the
separate assessment interface. No historical host release is auto-executed.

Later October 9, `whisper-repair.patch` became record 71. Its focused disposable-
index apply/reverse check passed after `whisper-source.patch`, without rerunning
unrelated apps. Most of its diff is the lockfile and native formatter output;
runtime changes remove unused remote-audio code, repair build type annotations
and preserve native styling under Tailwind 4. It does not replace inference.
Fresh installation, lint, build, 13 regressions and full dependency audit passed;
the direct-URL pilot passed public EN/ES browser checks. It remains absent from
the catalogue pending the owner's quality review. See [release and rollback](service-pack.md#whisper-repaired-direct-url-pilot-still-hidden-from-the-catalogue).

Several `*-source.patch` files are complete release-source diffs that include
Docker recipes, deployment configuration, notices, tests and lockfiles. They
are not all small runtime fixes. At the 8 October checkpoint, notable diffs included SafeTwitch's 4,645
changed lines (104 outside build/dependency metadata), LRCLIB's 1,829 (127), and
BiblioReads' 1,151 (165). AnonymousOverflow contains 568 lines outside that
metadata, including transport tests. Preserve those bounds; do not add product
features to transport/privacy adapters. Review runtime changes separately from
lockfiles and packaging with `git apply --numstat` and per-file diffs.

LibreMDB and the new Dumb repair candidate remain private; Whisper remains
hidden from discovery, with the repaired direct-URL pilot noted above. Rimgo and BreezeWiki still have separately documented media failures,
although BreezeWiki's tabs are repaired. A successful patch audit does not
establish a working provider connection or complete application workflow.

## Small adaptations outside patch files

| Adaptation | Current scope and removal gate |
| --- | --- |
| Galene `Dockerfile.galene` | Two native HTML option attributes make Simulcast default to off; assertions fail if upstream changes. Default-auto four-person relay tests failed; the off setting and then the deployed default passed UDP/TCP/TLS media checks. Keep native user controls. Remove when an upstream/default configuration passes those tests within the same resource bounds. No SFU/codec/authentication code was forked. |
| LiberaForms `liberaforms-privacy.py` | Exact-match build changes disable optional activity history/statistics and add source links. Keep native encrypted answers, consent/version records, permissions and key backups. Replace individual substitutions when native upstream configuration supplies the same privacy behavior. |
| Browser tools' build/preparation scripts | Disable remote imports/analytics or mirror required assets; retain native editing and export. Each upstream upgrade must repeat real workflow and network checks before dropping a substitution. |
| Wakapi summary patch | Missing OIDC-only controls and empty-summary guards, plus accurate free-service retention wording. Remove guards when upstream fixes them; replace wording with native instance branding when supported. |
| Binternet onion startup wrapper | Native Nginx startup/quit with narrowly guarded stale-socket recovery. Drop when the upstream startup lifecycle handles abandoned sockets safely. Never unlink an active listener or ordinary file. |
| CV startup and Nginx resource wrappers | Native readiness and worker/connection settings. These are deployment configuration, not new application APIs. Remove wrappers when upstream exposes equivalent supported settings. |
| SearXNG log hook | Redacts selected query-bearing records. Native comprehensive redaction would replace it after tests; it is not a guarantee about every future logging path. |

## Upgrade and removal procedure

1. Pin the proposed upstream revision and review its release/security changes.
2. Check whether native configuration replaces each local concern. Remove only
   that adaptation in a temporary build; do not weaken egress, source availability
   or access controls merely to make a build pass.
3. Reproduce dependency installation/build, then run the relevant native
   workflow, privacy and isolation checks. Run the patch audit for remaining
   patches against their explicitly updated pins.
4. Publish matching source/build recipes, deploy only the affected service and
   retain its previous image/configuration. Remove obsolete adapters from the
   new release after verification; retain old published source archives.

New relay files are separate from Galene and PairDrop. Removing the relay uses
its documented ICE/firewall rollback; it does not require reverting the native
room configuration or deleting invitations, secrets, certificates or user data.

## October 8 disclosure and generator follow-up

Two narrow static-tool patches replace insecure `Math.random()` sampling in
OmniTools' password generator and IT Tools' token generator with WebCrypto
randomness. Their digest-gated artifact edits, native-browser checks and removal
conditions are recorded in the same manifest; no new password service was added.

The FMD disclosure patch replaces its hardcoded general privacy assurances with
EN/ES voseo instance notes, using the existing i18next system and native privacy
route. Spanish privacy text is complete; other upstream application namespaces
fall back to English. The server API binary stays the pinned upstream 0.17.0
image. Its native `--web-dir` option selects the versioned, read-only web build.
Upstream 0.17.0 uses a plain file server in that mode, so the existing gateway
rewrites only `/privacy` to the web entry point internally, preserving the query
string. The Android embedded privacy route stays available; APIs are unchanged.

Reproduction: `node deployment/community/prepare-fmd-web.mjs` checks revision
`224b60c0756ff363bc19063082a8a1543559cf96`, applies the four-file patch, installs
with the upstream pnpm 11.20.0 frozen lockfile, runs TypeScript/Vite, and creates
a new output directory. It refuses to overwrite an existing versioned output.
The source publisher includes upstream source, patch, lockfile and deployment
recipe, excluding dependencies, private configuration and operational records.

The apply/reverse audit passed all 25 entries. FMD's build/typecheck and four
normal/embedded EN/ES mobile privacy checks passed with native language switching,
keyboard links, no horizontal overflow and no external requests in that page.
The upstream ESLint command fails before checking source because its pinned
TypeScript 7.0.2 is unsupported by its pinned typescript-eslint 8.65.0. No
unrelated dependency change was made to conceal that limitation.

The native override was deployed on 8 October 2026. The public HTTPS check
passed all four EN/ES normal/embedded cases. Native image digest, resource limits,
read-only filesystem and database schema matched the pre-change snapshot;
SQLite integrity passed. The native API test verified invitation rejection,
opaque-data round trip and account isolation, then deleted both fictional
accounts. The FMD security discovery URL resolves to the live canonical portal
file. The subsequent 9 October FMD p2 check passed native browser decryption,
ZIP download/reopening and exact fictional CSV/image/metadata assertions, with
zero-value preservation and native deletion/token rejection. See
[fmd-export-verification-2026-10-09.md](records/fmd-export-verification-2026-10-09.md).
Physical Android recovery, push delivery and account ZIP import remain untested.

## Restricted 13ft evaluation and Resume tracking correction

The inventory also includes the stopped, fixture-only 13ft evaluation. Its
one-file patch is not a public deployment approval; see 13ft-review.md for
enforced restrictions and the remaining arbitrary-URL boundary.

Reactive Resume's three-file source correction disables the common counting
predicate before visitor identifiers/deduplication, removes the browser download
event and removes the owner statistics widget. Digest-gated compiled edits
match that source in the pinned official image and version browser asset URLs.
Historical records are not deleted. Replace this adaptation when a native
instance-wide opt-out passes the same regression checks. Native owner/public,
PDF/JSON export and sharing checks passed in isolation and over public HTTPS.
Deployment, synthetic-data evidence and recovery are recorded in
[the correction record](records/reactive-resume-privacy-2026-10-08.md).

## PrivateBin homepage discovery, 9 October

The pinned 2.0.6 application's native `template` setting selects a custom copy
of its Bootstrap 5 template. A small source patch adds an EN/ES voseo homepage
introduction, descriptive metadata and Utilibre icon references. Only the empty,
error-free homepage is indexable. Paste/query/error views retain noindex; request
values and submitted content never enter the homepage metadata. Native Nginx
include files serve the icons and scoped crawler rules. The original container
image and upstream template are retained.

`deployment/utilibre/privatebin-discovery/prepare.py` checks the exact upstream
revision and template digest before applying the patch. The patch's apply/reverse
record is in the existing manifest. Remove the adaptation when upstream instance
configuration provides the same scoped behavior and the recorded checks pass.
This does not change encryption, expiry, storage, backup retention or account
requirements. See the dated PrivateBin discovery record for deployment checks
and rollback.

## TRIP stylesheet loading, 9 October

The one-line `deployment/trip/rendering.patch` selects Angular's native
`optimization.styles.inlineCritical=false` production option. The previous
build kept the main stylesheet in print-only mode because its inline activation
handler was blocked by the instance's script policy. The new build emits a
normal stylesheet link and preserves the strict CSP. It changes no travel data,
permissions, providers or retention. Keep the adaptation until the upstream
build loads styles under the same policy and desktop/mobile checks pass without
it. The patch is separately removable from the instance and dependency patches.

### Chhoto form and instance-note layout

`deployment/chhoto/layout.patch` follows the no-analytics/local-assets patch against the same pinned7.8.3 release. It changes stylesheet discovery and responsive spacing only. The public browser reproduced the bilingual note block overlapping the form because it inherited absolute toolbar positioning. Remove this patch when upstream supported branding accommodates the notes without overlap; keep the existing privacy adaptation separately. See `chhoto-deployment-2026-10-09.md` for verification and rollback.

The TRIP rendering adaptation also handles the native missing public-share resource (404) without throwing an Angular exception. Other failures still propagate; it does not create sharing links or change authorization.

## 9 October native repair checkpoint

All 68 indexed patches applied and reversed against their exact upstream trees.
The latest check includes Donetick p3 account-session deletion, BreezeWiki p3
native tab initialization and the private Dumb cache/error/rendering repair.
The record does not turn Dumb into a public service: Genius retrieval remains
subject to the separate access test in `dumb-repair-2026-10-09.md`. WBO p3 uses
its existing native template/configuration integration, with a separate tested
temporary-state preservation procedure; it adds no application patch.

Evidence: `/opt/utilibre/reports/queue-completion-20261009/source-patches-final.json`.

## Kittygram recovery, 20 December 2026

Keep the existing Kittygram patch in place. The follow-up
`deployment/community/kittygram-recovery.patch` depends on it. Run the
following as an unprivileged user with read access to the pinned upstream
Git repository and a new private work directory on disk in `$work`.

```sh
export TMPDIR="$work"
python3 -B scripts/audit-source-patches.py \
  --prepare deployment/community/kittygram-recovery.patch --output "$work/replay"
```

The replay produces immutable blobs indexed by SHA-256. For the image context
use the five changed Lua paths from the difference between the two Kittygram
recipes' `after` arrays in `deployment/maintenance/source-replay.v1.json`.
Materialize only these five new blobs at their relative paths, with no links
or extra files. Create sorted `before` and `after` files in sha256sum format
for those paths from the respective recipes. Include only the two Alpine
3.23 main x86_64 SQLite packages pinned in the Dockerfile. Validate the
original image and its BusyBox repair per the December 20 release record.
The parent tag in this Dockerfile must resolve to the locally verified
image, with the original runtime configuration. Never pull it by tag.

```sh
docker build --network=none --pull=false \
  -f deployment/community/Dockerfile.kittygram-recovery \
  --iidfile "$work/kittygram.id" "$work/context"
docker run --rm --network=none --read-only --pull=never --cap-drop=ALL \
  --user=65534:65534 --security-opt=no-new-privileges --pids-limit=32 \
  --memory=256m --cpus=1 --entrypoint=/usr/local/openresty/luajit/bin/luajit \
  -v "$PWD/deployment/community/kittygram-recovery.test.lua:/test.lua:ro" \
  "$(cat "$work/kittygram.id")" /test.lua /app
```

Repeat all five suites from the November 6 public source archive against
the candidate with that same sandbox. Pass `/app/lib/instagram/web/user/grid.lua`
to CACHE-REUSE and `/app` to the others. Require a fresh exact-image package
comparison, isolated homepage and gateway checks, and the complete matching
source offer before release. Keep the separately running Valkey instance
and the existing firewall rules. A local cooldown or a failed optional write
must never trigger an extra provider request. Scope any rollback to the
previous application and gateway pins and source link. Keep both archives.

## Gathio and Kittygram, December 21

The source ledger contains two additional ordered repairs. Run
`scripts/audit-source-patches.py` in the same disk-backed workspace as
the preceding repair. For a full source checkout, start at the recorded
revision and apply each prerequisite in order, followed by the named patch.
Check the lock's file hashes. The corresponding archives contain applied
source, so skip that step when starting from those.

### Gathio

Use the Gathio database patch in `deployment/calendar/gathio`. The updated
frozen lock includes the original MongoDB 4.17.2 backport. The database URL
must use the single internal FerretDB alias on port 27017 or the loopback
test endpoint, the gathio user and database and a URL-safe password. No
SRV discovery, external hosts, alternate ports, options or replica lists are
accepted. Keep credentials outside the build. Do not copy production data.

For the bounded image update, verify that the reviewed December 21 parent
`utilibre-gathio:20261221-1cc4d65eacc5` resolves locally to
`sha256:74855d467bcd641637062c383a87389b4565cfe23c6d45606bcfbefc9cd59bf0`.
Use the npm registry packages typescript 5.9.3 and mongoose 6.13.14 after
signature and integrity checks. The helper also verifies the exact files.
Run the following from the repository with paths to those inputs, the
fully patched source and an empty private work area on disk.

```sh
dir=deployment/calendar/gathio
node "$dir/prepare-database.mjs" "$source" "$typescript/lib/typescript.js" \
  "$packages/mongoose-6.13.14.tgz" "$work/context"
docker build --network=none --pull=false -f "$dir/Dockerfile.database-20261221" \
  --iidfile "$work/image" "$work/context"
image=$(cat "$work/image")
docker run -i --rm --network none --read-only --pull=never --cap-drop=ALL \
  --security-opt no-new-privileges --pids-limit=32 --memory=256m --cpus=1 \
  --entrypoint node "$image" --input-type=module - --direct-20261221 \
  <deployment/maintenance/gathio-js-20261216/check-runtime.mjs
node deployment/maintenance/go-closure/check-ferretdb.mjs --app-image="$image"
```

The last check uses the installed database image IDs to create a disposable
stack with fictional credentials, events and images. Set TMPDIR to a new
private work directory under /var/tmp/codex. Retain the current verified
backup before release. The service uses no new schema or data migration.
The scanner still matches the MongoDB package version. Keep its separate
review open. The startup restriction is specific to this installation.

### Kittygram

Start with the December 20 tree and apply `kittygram-comments.patch`.
The corresponding source includes the seven synthetic suites. For the
incremental Docker build use `deployment/community/Dockerfile.kittygram-comments`
with only app.lua, lib/instagram/web/get_post.lua and
views/widgets/post_card.etlua at those relative paths. Verify that the
local recovery parent still resolves to
`sha256:7e99575e9bf2a77a8e4ea60fea0139c5a6b27d5c370fc7cec114f4bbe6eeb822`.
Use the same isolated Docker options as the earlier recovery. Run LuaJIT
on each test with /app as its argument, except CACHE-REUSE, which takes
/app/lib/instagram/web/user/grid.lua. Finally run
`python3 -B deployment/community/check-kittygram-cache.py "$image" "$cache_image"`
with both exact image IDs. It uses a fresh Valkey and fictional posts.

A cached post can show cached comments immediately. If comments have expired,
the reader may load them explicitly. A shared pause returns an eligible saved
copy or the remaining wait time without waiting on the refresh lock. The
two-hour maximum, provider budget and progressive pauses stay unchanged.

### Kittygram recovery after provider pauses, December 21

The follow-up `deployment/community/kittygram-admission.patch` depends on
the comments patch. Replay the complete sequence with
`scripts/audit-source-patches.py --prepare deployment/community/kittygram-admission.patch --output "$work/replay"`.
Use an empty context and copy the nine changed files from the exact replay
blobs at the paths in `Dockerfile.kittygram-admission`. Verify that the
local comments parent is
`sha256:64bf2eaee260b8e81de3517bb2a80d7d015b9a80efe5b411a337e7f2fdf5da8b`.
Build with `--network=none --pull=false`. The Dockerfile checks both sides
of each change. Retain all seven previous Lua suites and add
`kittygram-admission.test.lua` with the same LuaJIT invocation. Run
`python3 -B deployment/community/check-kittygram-cache.py "$image" "$cache_image" --admission`
against local image IDs. It uses a disposable, isolated Valkey instance.

The first genuine request after a rejection gets a 30-second recovery
slot. A valid JSON response can end it early. Local refusals do not start
a fresh provider pause. HTML and API requests check the shared wait before
spending their own quotas. No timer sends trial traffic. The original
budget and cache maximum ages still apply. Public profile grids can expand
captions already present in the page. A caption does not count as a
delivered post. A cold post can still fail while Instagram limits access.

Before any release, prepare the complete matching source offer from the
earlier archive, the replayed files, the full patch chain, build rules and
tests. Retain the previous archive, exact Compose settings and image. Change
only Kittygram's image and source notice. Keep the existing cache and gateway.
Keep the degraded notice until actual delivery improves across complete days.
