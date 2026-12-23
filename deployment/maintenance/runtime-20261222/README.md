# December 22 runtime packages

[The inventory](inputs.json) records 23 local candidate images. Only the
entries marked `released` reached production in this batch. The local tags
are names on the build host. A tag alone does not establish image identity.
The retained parent is needed for an incremental rebuild.

For each pair, `old` and `new` count all scanner matches on the saved image
archives. `eligible` counts open records with a listed fix on this image
in the earlier fleet queue. `removed` counts those records only when the
advisory, package and installed version were observed on the parent and
the advisory and package pair was absent on the candidate. A finding that
remains on a newer version is still open. `additionalPairs` counts new
advisory and package combinations. Multiple roles may share one image.

## Follow-up on 23 December

Projects, Bookplate, WBO and the Chitchatter tracker now use the semver
versions pinned in the inventory. Verify the [source archive](https://tools.utilibre.org/utilibre-source/semver-20261223-source.tar.gz)
against each released entry's `source.sha256`. Its README describes the
offline rebuild with the original parent. Keep the parent available for
rollback. The [Wallabag update](../../pack/wallabag/README.md) uses the
22 December Wallabag entry as its parent.

For each of the 14 semver candidates, run the following check on the two
offline assessment directories. Each needs its own raw scanner report.
Use the same fresh advisory snapshot for both.

```sh
python3 -IB deployment/maintenance/runtime-20261222/check_semver.py \
    projects-app "$before/assessment.json" "$after/assessment.json"
```

The check compares image configuration and layer identities, rejects new
findings and checks every removed package occurrence against the pinned
paths. It grants no release approval. In the first four semver releases, nine
occurrences corresponded to six queue records for one advisory.

Isolated checks exercised two tracker peers, drawing, reconnect and SVG
export in WBO, and database and upload restoration for Projects and
Bookplate. They covered the parent, replacement, rollback and reapplication.
After each deployment we checked the changed files, local service responses
and unrelated container identities. These checks did not cover public HTTPS.

### Second rollout on 23 December

- SimpleLogin now uses `simplelogin-patch` on the web, SMTP and jobs
  containers. We verified a fresh recovery point, then checked the login
  page, SMTP greeting and NOOP, worker state and seven files per role.
  The change and local checks took about 50 seconds. We sent no mail.
- BiblioReads now uses semver 7.8.6 inside Sharp. The
  [source supplement](https://tools.utilibre.org/utilibre-source/biblioreads-semver-20261223-source.tar.gz)
  matches `biblioreads-biblioreads.source.sha256`. Offline trials covered
  image resizing, WebP output, selector parsing and serialization, the
  homepage, contact page and JavaScript. They excluded Goodreads.
- Wakapi now uses the 148-root Debian bundle pinned under `wakapi-ca`.
  We repeated the isolated account tests with fresh databases and separately
  started restored copies of the encrypted backup. Both sequences covered
  the parent, replacement, rollback and reapplication. Checks included
  SQLite integrity, foreign keys and schema. Production OIDC was outside scope.

BiblioReads and Wakapi each responded locally in under three seconds.
These timings include checks and do not measure end-user downtime.
New image identities require fresh review of prior backports even if
the affected files did not change.

### Third rollout on 23 December

The next nine semver updates covered ByteStash, Rallly, the internal Uptime
Kuma, Actual, the Penpot admin console, Reactive Resume, Grist, Spliit and
Wishlist. The [source supplement](https://tools.utilibre.org/utilibre-source/semver-nine-20261223-source.tar.gz)
contains 73 files. Check its SHA-256 against the matching inventory entries.

Paired offline scans on the same 23 December snapshot found 19 fewer
occurrences across 15 queue records and no new occurrences. Isolated
startup, rollback and reapplication tests preceded each rollout. Live
checks covered local responses, changed files, configuration, networks
and unrelated containers. First matching responses took 3 to 22 seconds
from the start of each replacement. These checks exclude public routing
and real user sign-ins.

### Check the retained Caddy and Wakapi builds

The module metadata still records go-jose v3.0.5. We rebuilt both programs
offline from the retained vendored sources with the Linux amd64 Go 1.27.5
Alpine compiler image (local image ID
`sha256:116c17d8c68fa18fe4d06e6701246279c4640780f2b45d91282fa33b3bc8e3b1`).
The rebuilt Caddy matched the binaries in Wishlist and the three newsletter
roles. The rebuilt Wakapi matched its running binary.

Run each build in its own project root with network access disabled.
Set `work` to an empty disk-backed directory and use a local compiler.

```sh
export CGO_ENABLED=0 GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off
export GOCACHE="$work/cache" GOMODCACHE="$work/modules" TMPDIR="$work"
(cd "$caddy_tree" && GOEXPERIMENT='' go build -p 2 -trimpath -mod=vendor -buildvcs=false -o "$work/caddy" .)
(cd "$wakapi_tree" && GOEXPERIMENT=jsonv2 go build -p 2 -trimpath -mod=vendor -buildvcs=false -ldflags '-s -w' -o "$work/wakapi" main.go)
```

With Python 3.11 or later, pass the target name, its source tree, the
rebuilt output and an independent copy of the deployed binary. Repeat
for each consuming role. The check reads the files without executing them.

```sh
check=deployment/maintenance/runtime-20261222/check_rebuild.py
python3 -IB "$check" caddy "$caddy_tree" "$work/caddy" "$deployed_caddy"
python3 -IB "$check" wakapi "$wakapi_tree" "$work/wakapi" "$deployed_wakapi"
```

The check compares three vendored files and both binary digests to
the December pins. It cannot establish who produced the inputs, validate
a different version, or approve a finding. Keep the build log and source
provenance with the review. The [earlier repair inputs](../security-20261028/jose-v3-inputs.json)
document the pinned JWK change.

## Recreate an Ubuntu context offline

The archive signer and Ubuntu InRelease hashes are in the inventory.
The security and updates indexes agreed on each package digest. Obtain
the corresponding archives from a verified mirror or a retained package
pool. The `Filename` field identifies the relative archive path. Store the
bytes as `<suite>-<package>.deb` in the input pool. Keep the pool separate
from the new build context.

Set `pool` and `context` to disk-backed paths. The output must be new.
The preparation command checks package size and SHA-256 before calling
`dpkg-deb` to verify the name, version and architecture. The only output
files are the selected packages and a checksum list. It does not install
packages, change Compose or invoke Docker.

```sh
set -eu
dir=deployment/maintenance/runtime-20261222
python3 -B -m unittest discover -s "$dir"
python3 -B "$dir/prepare.py" addy-db "$pool" "$context"
```

For a local rehearsal, use the printed `baseTag`, `base` and `user` as
`parent`, `expected` and `runtime_user`. Choose an unused local `trial` tag
and serialize builds. Check host headroom before starting.

```sh
set -eu
free -g
test "$(free -g | awk '/Mem:/{ print $7 }')" -ge 15
test "$(docker image inspect --format '{{.Id}}' "$parent")" = "$expected"
if docker image inspect "$trial" >/dev/null 2>&1; then exit 1; fi
docker build --network=none --pull=false --no-cache \
  -f deployment/maintenance/Dockerfile.debian-runtime-refresh \
  --build-arg "BASE_IMAGE=$parent" --build-arg "RUNTIME_USER=$runtime_user" \
  -t "$trial" "$context"
```

Compare the two installed package inventories, image configuration and
changed files. Run the application and recovery tests and obtain a fresh
paired scan for the exact build before considering a rollout. The recorded
result applies only to the recorded image ID.

## PHP and Node.js

For Composer, the inventory records the locked source commits, downloaded
archive digests and hashes of the resolved lock and installed metadata.
Pollaris uses a [source supplement](https://pollaris.utilibre.org/utilibre-source/pollaris-dependencies-20261222-source.tar.gz)
alongside its prior release sources. Verify the archive against the
`pollaris-worker.source.sha256` value before use. It contains the replacement
source trees, autoloader, lock, Dockerfile and incremental build instructions.

The Node.js records identify exact package locations, original manifest
digests, nested dependency presence and replacement versions. The signed
npm metadata was checked during acquisition. The registry integrity strings
pin the archives. The staging inputs preserve nested dependencies and
ownership. No Node.js pin in this batch authorizes changing a live service.

See the [maintenance record](../../../docs/records/maintenance-2026-12-22.md)
for release scope, verification and outstanding work.

### Wallabag and Addy

The [Wallabag dependency supplement](https://tools.utilibre.org/utilibre-source/wallabag-app-20261222-source.tar.gz)
and [Addy dependency supplement](https://tools.utilibre.org/utilibre-source/addy-app-20261222-source.tar.gz)
contain their updated package sources, Composer metadata, licenses, and
Docker build instructions. Check the SHA-256 digest under each image's
`source` entry before extracting. The Addy archive covers both the web
application and the mail handler. Keep their two lockfiles separate.
Each supplement needs the recorded parent image.

### CryptPad offline staging

CryptPad mounts application code from a separate checkout. Its npm
package update is independent of the container image. Use the reviewed
[semver 7.8.6 archive](https://registry.npmjs.org/semver/-/semver-7.8.6.tgz)
and a copy of the exact source tree with its installed npm metadata.
Use a new disk-backed output directory outside the checkout.

```sh
python3 -B deployment/maintenance/runtime-20261222/cryptpad_semver.py \
    "$source" "$archive" "$output"
```

The preparation step checks the archive and both lockfile digests, then
creates only the replacement package and two updated locks. It runs no
installation scripts. Test these three paths together on a disconnected
copy with fictional data. Keep the old package and both old locks together
for rollback. Before a live change, verify the recovery point, prepare the
matching source offer and wait for an idle service or an approved window.
The scanner reads the mounted lock. A lockfile-only edit would leave the
code in use unchanged.

## Two further builds after the 21:16 scan

These builds used the newly scanned production images as parents. Do not
sum the eligible counts across snapshots. The inventory includes two
successive builds of SimpleLogin.

- `simplelogin-patch` uses the released `simplelogin-smtp` image and the
  updated Ubuntu patch package. Reuse the Ubuntu preparation steps with
  `simplelogin-patch` as the service. In isolation we verified the package
  inventory, application login, API and worker, database restoration,
  rollback and deletion of the fictional records.
- `wakapi-ca` replaces the distroless certificate bundle and its two
  Debian package metadata files. The application executable was unchanged.
  We exercised account creation, session handling, authenticated heartbeat,
  anonymous rejection and health checks on the old, new and old images
  with fresh isolated databases. This test excludes production OIDC.

### Recreate the Wakapi context

Use a fresh disk-backed directory for `work` and the verified Debian
archive for `deb`. Check the package signature chain when obtaining it.
The following steps check its digest, concatenate the 148 shipped
Mozilla certificates in filename order and copy the upstream package
control files. They do not install anything on the host.

```sh
set -eu
dir=deployment/maintenance/runtime-20261222
python3 -B - "$dir" "$deb" "$work" <<'PY'
import hashlib, json, pathlib, shutil, subprocess, sys
directory, archive, work = map(pathlib.Path, sys.argv[1:])
entry = json.loads((directory / 'inputs.json').read_text())['images']['wakapi-ca']
def check(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise SystemExit(f'Digest mismatch for {path.name}')
check(archive, entry['archiveSha256'])
check(directory / 'Dockerfile.wakapi-ca', entry['dockerfileSha256'])
work.mkdir(mode=0o700)
root, context = work / 'package', work / 'context'
subprocess.run(['dpkg-deb', '-R', archive, root], check=True)
context.mkdir()
certs = sorted((root / 'usr/share/ca-certificates/mozilla').glob('*.crt'))
if len(certs) != 148:
    raise SystemExit('Unexpected certificate count')
(context / 'ca-certificates.crt').write_bytes(b''.join(p.read_bytes() for p in certs))
shutil.copyfile(root / 'DEBIAN/control', context / 'ca-certificates')
shutil.copyfile(root / 'DEBIAN/md5sums', context / 'ca-certificates.md5sums')
for name, digest in entry['files'].items():
    check(context / name, digest)
PY
```

Use `$work/context` with `Dockerfile.wakapi-ca` and the exact parent
verified as in the Ubuntu example. Check the resulting root set against
the parent. Only the two fingerprints in `removedRootsSha256` should
disappear and there should be no additions.
