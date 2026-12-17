#!/usr/bin/env bash
# Package the frozen app only. No engine socket, package resolution or activation.
set -euo pipefail
export LC_ALL=C
unset TAR_OPTIONS
[[ $# == 4 && $EUID != 0 ]] || {
    echo 'Usage (unprivileged): package-trial.sh PARENT.oci.tar PROD BUILD NEW-DIRECTORY' >&2
    exit 2
}
parent=$(realpath -e -- "$1")
prod=$(realpath -e -- "$2")
build=$(realpath -e -- "$3")
dest=$(realpath -m -- "$4")
[[ "$dest" == /var/tmp/codex/* && ! -e "$dest" && ! -L "$4" ]]
[[ -f "$parent" && -d "$prod/node_modules" && ! -L "$prod/node_modules" ]]
[[ -d "$build/dist" && ! -L "$build/dist" && ! -L "$prod/package.json" ]]
[[ $(df -k --output=avail -- "$(dirname "$dest")" | tail -n 1) -ge 2097152 ]]
check() {
    [[ $(sha256sum <"$1" | cut -d' ' -f1) == "$2" ]] || {
        printf 'Digest mismatch for %s\n' "$1" >&2
        exit 1
    }
}
check "$parent" 02999429eeecafc8f333e7b52e5d5eb307ade37b18ae957362dcd40f953b2180
check "$prod/package.json" be7f573c09df73536fd9fcc3750db98b33bab0c511cff944b1482142ac1d05d4
cmp "$prod/package.json" "$build/package.json"
mkdir -m 700 -- "$dest"
cd "$dest"
umask 022
mkdir -p files/srv/gathio new
cp -a -- "$prod/node_modules" "$prod/package.json" "$build/dist" files/srv/gathio/
modules=files/srv/gathio/node_modules
# These two pnpm bookkeeping timestamps vary across otherwise identical installs.
for f in .modules.yaml .pnpm-workspace-state-v1.json; do
    [[ -f "$modules/$f" && ! -L "$modules/$f" ]]
done
sed -Ei 's/("prunedAt": )"[^"]+"/\1"Thu, 01 Jan 1970 00:00:00 GMT"/' "$modules/.modules.yaml"
sed -Ei 's/("lastValidatedTimestamp": )[0-9]+/\10/' "$modules/.pnpm-workspace-state-v1.json"
# OCI opaque directory prevents removed dependencies leaking in from the parent.
[[ ! -e "$modules/.wh..wh..opq" && ! -L "$modules/.wh..wh..opq" ]]
touch "$modules/.wh..wh..opq"
archive() {
    tar --format=gnu --sort=name --numeric-owner --owner=0 --group=0 --mtime=@0 -cf "$@"
}
archive layer.tar -C files srv/gathio/node_modules srv/gathio/package.json srv/gathio/dist
check layer.tar d96a58b331d42259be643b43a8efd6a60dc4167321bebb7b572f25f981f52acd
tar -xf "$parent" --no-same-owner -C new
timeout 100 umoci raw add-layer --history.created 2026-12-16T19:55:00Z \
    --history.created_by "Utilibre Gathio pnpm frozen application and preserved driver" \
    --compress gzip --image new:candidate layer.tar
timeout 40 umoci gc --layout new
archive candidate.oci.tar -C new blobs index.json oci-layout
check candidate.oci.tar b4b298fa2ce5206406611a936f647e5b9dfb92baeedd21a44ffc4eeea583c6e3
sha256sum candidate.oci.tar
