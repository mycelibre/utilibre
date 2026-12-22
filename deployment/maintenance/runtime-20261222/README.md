# December 22 runtime packages

[The inventory](inputs.json) records 21 local candidate images. Only the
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
