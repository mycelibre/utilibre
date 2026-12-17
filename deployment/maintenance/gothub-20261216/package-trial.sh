#!/usr/bin/env bash
# Offline trial only. Consume a signed-APK install and the tested binary.
set -euo pipefail
export LC_ALL=C
unset TAR_OPTIONS
[[ $# == 4 && $EUID != 0 ]] || {
    echo 'Usage (unprivileged): package-trial.sh PARENT.oci.tar UPDATED_ROOT GOTHUB NEW_DIRECTORY' >&2
    exit 2
}
parent=$(realpath -e -- "$1")
root=$(realpath -e -- "$2")
app=$(realpath -e -- "$3")
dest=$(realpath -m -- "$4")
[[ -f "$app" && -x "$app" && -f "$parent" && -d "$root" ]]
[[ "$dest" == /var/tmp/codex/* && ! -e "$dest" && ! -L "$4" ]]
[[ $(df -k --output=avail -- "$(dirname "$dest")" | tail -n 1) -ge 524288 ]]
check() {
    [[ $(sha256sum <"$1" | cut -d' ' -f1) == "$2" ]] || {
        printf 'Digest mismatch for %s\n' "$1" >&2
        exit 1
    }
}
check "$parent" 9307c2bf058b3db4de7b4c648d828146e3b33431826233085ab320842058148b
check "$app" dc83e8f405a5cd2e6824f11a1c4feedcf7d52d4053d00ff321fbebf3ae7e16d5
check "$root/lib/apk/db/installed" effc3b4612ab37a22f01a5b2dcac229089bb8b4002429e6ac5dba0e44b439d78
mkdir -m 700 -- "$dest"
cd "$dest"
umask 022
mkdir -p files/app files/usr/lib new
install -m 755 "$app" files/app/gothub
# Preserve the original world, logs and other files. Hide the retired library.
[[ ! -e "$root/usr/lib/libz.so.1.3.2" ]]
[[ $(readlink "$root/usr/lib/libz.so.1") == libz.so.1.4 ]]
touch files/usr/lib/.wh.libz.so.1.3.2
archive() {
    tar --format=gnu --sort=name --numeric-owner --owner=0 --group=0 --mtime=@0 -cf "$@"
}
archive layer.tar -C files app/gothub usr/lib/.wh.libz.so.1.3.2 \
    -C "$root" lib/apk/db/installed lib/ld-musl-x86_64.so.1 \
    usr/lib/engines-3/{afalg,capi,loader_attic,padlock}.so \
    usr/lib/libcrypto.so.3 usr/lib/libssl.so.3 usr/lib/libz.so.1 usr/lib/libz.so.1.4 \
    usr/lib/ossl-modules/legacy.so
check layer.tar 68dd044031377a834a865bc29597a5ac3a70f691c9ff8e87e5d07d7ee9fa826e
tar -xf "$parent" --no-same-owner -C new
timeout 60 umoci raw add-layer --history.created 2026-12-16T20:40:00Z \
    --history.created_by "Utilibre GotHub Go 1.26.12 and Alpine 3.23 package trial" \
    --compress gzip --image new:candidate layer.tar
timeout 30 umoci gc --layout new
archive candidate.oci.tar -C new blobs index.json oci-layout
check candidate.oci.tar b23ec6df2d5fb0fdfb06bbec118af7a71ab908317bb4a8f91399ebdc456a8012
sha256sum candidate.oci.tar
