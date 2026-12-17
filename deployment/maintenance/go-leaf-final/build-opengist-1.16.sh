#!/bin/bash
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# Run inside an isolated worker. See docs/records/space-and-updates-2026-12-17.md.
set -euo pipefail
umask 077
export LC_ALL=C GOENV=off GOTOOLCHAIN=local GOTELEMETRY=off GOMAXPROCS=3
export CGO_ENABLED=0 GOFLAGS= GOWORK=off GOPROXY=off
unset TAR_OPTIONS
adapter=$(realpath -- "$0")
patch_name=patches/opengist-account-cleanup-1.16.patch
cleanup=false
expected=b65fe213831ddfab436cfdc26147ab8bb0be72ce03e5ba5d8015d33babe95e35
if [[ ${1-} == --account-cleanup ]]; then
    shift
    cleanup=true
    expected=9d45f4903635d958678b5b3078429660da37b4b72c43b4a7a6cce3b562393c6c
fi
[[ $EUID != 0 && ! -S /var/run/docker.sock ]]
check() {
    [[ -f "$1" && ! -L "$1" && $(sha256sum < "$1" | cut -d' ' -f1) == "$2" ]] ||
        { echo "Unexpected input or output: $1" >&2; exit 1; }
}
locks() {
    check go.mod df5eefb5ae12a9a0c9445723f85421fa2583287803be9cf69a95026921229946
    check go.sum 338346d948f8c2a8db999a51cd9f74a445ed380fa500043b28cd5a2b7b06cd30
}
extract() {
    check "$1" fdf464bda2b8f45313ac5b0b4cedffee36308aaf7792fe9c2fd0a1e7b2bfb05c
    check "$2" 13af439f5c7da34b6e62d492ee321885bc12dee338a2bfcd2818e431e544702a
    mkdir -m 700 -- "$3"
    tar -xzf "$1" --strip-components=1 -C "$3"
    tar -xzf "$2" --strip-components=1 -C "$3/public"
    cd -- "$3"
    [[ -s public/.vite/manifest.json ]]
    if "$cleanup"; then
        local patch_file="${adapter%/*}/$patch_name"
        check "$patch_file" 50d5f87c4067e2a08e5a7614d83bf892968616dcfa4fb983ed4c405d83196d6c
        check internal/db/user.go decc7b2242af8af1da203cc62a0c102bfd9954e2c5940c29a2fa890995c8e664
        git apply --check "$patch_file"
        git apply "$patch_file"
        check internal/db/user.go 76bb4a5ffdc3c00a8a0589c28cb9fc069619546ae2d3b82e1a60ee6204f48f2b
    fi
}
unpack() {
    [[ $(go version) == 'go version go1.27.5 linux/amd64' ]]
    extract "$@"
    go mod edit -require=golang.org/x/net@v0.64.0 -require=golang.org/x/crypto@v0.60.0
    cat >>go.sum <<'SUMS'
golang.org/x/crypto v0.60.0 h1:ZZMKc4TJTB73XU6H3cfAlI5bOWTnn47DUwAop52Vv/I=
golang.org/x/crypto v0.60.0/go.mod h1:NhOHI5RBk/SM9yMD4GtHS6kNo+dnvAWYDXffMinM6+U=
golang.org/x/net v0.64.0 h1:53ifrhEzp+ONK30skBCpjs0ucZyn/eIpWUhqQQjrFNM=
golang.org/x/net v0.64.0/go.mod h1:gOcQcV4PHo2QhD63hJ2d6hB5KrznRWNqYXmFsfIVSWc=
SUMS
    sort -u -o go.sum go.sum
    locks
}
case "${1-}" in
    source)
        # Stage an inspectable offer without copying any part of a running home.
        [[ $# == 5 && -d "$4" ]]
        lockdir=$(realpath -- "$4")
        mkdir -m 700 -- "$5"
        mkdir -m 700 -- "$5/inputs"
        install -m 644 -- "$2" "$5/inputs/src.tgz"
        install -m 644 -- "$3" "$5/inputs/webdist.tgz"
        install -m 755 -- "$adapter" "$5/inputs/build-opengist-1.16.sh"
        cd -- "$5"
        extract inputs/src.tgz inputs/webdist.tgz opengist
        install -m 644 -- "$lockdir/go.mod" "$lockdir/go.sum" .
        locks
        [[ -s LICENSE ]]
        cd ..
        cat >REBUILD.md <<'END'
# Utilibre Opengist 1.16.0, 2026-12-17

The opengist directory contains upstream 272e300a6fd6a64bf0bd26607c7cc6bb6307f063
and its release web assets. Utilibre updated x/net to v0.64.0 and x/crypto
to v0.60.0 in go.mod and go.sum. See opengist/LICENSE.

Use Go 1.27.5 on linux/amd64 in an unprivileged worker with a disk-backed
temporary directory and caches. From this directory prepare the locked tree
and fetch modules with checksum verification enabled.

```sh
inputs/build-opengist-1.16.sh prepare inputs/src.tgz inputs/webdist.tgz prepared
cmp prepared/go.mod opengist/go.mod
cmp prepared/go.sum opengist/go.sum
(cd prepared && GOTOOLCHAIN=local GOPROXY=https://proxy.golang.org go mod download)
```

Disconnect the worker from external networks. Reuse the module cache.
The adapter checks the executable digest and runs the selected upstream tests.

```sh
inputs/build-opengist-1.16.sh build inputs/src.tgz inputs/webdist.tgz replay
```
END
        if "$cleanup"; then
            install -Dm644 "${adapter%/*}/$patch_name" "inputs/$patch_name"
            sed -i 's|^inputs/build-opengist-1.16.sh |inputs/build-opengist-1.16.sh --account-cleanup |' REBUILD.md
            cat >>REBUILD.md <<'END'

This build also applies inputs/patches/opengist-account-cleanup-1.16.patch.
It deletes the account's TOTP enrollment as part of deleting the account.
Use Git for patch application. Keep the patch next to the adapter under
inputs/patches. The adapter verifies the source file before and after the edit.
END
        fi
        tar --sort=name --format=gnu --owner=0 --group=0 --numeric-owner --mtime=@0 \
            --mode='u+rwX,go+rX,go-w' -cf - REBUILD.md inputs opengist | gzip -n > source.tar.gz.partial
        mv source.tar.gz.partial source.tar.gz
        sha256sum source.tar.gz
        ;;
    prepare)
        [[ $# == 4 ]]
        unpack "$2" "$3" "$4"
        ;;
    build)
        # Re-extract the original bytes instead of trusting a writable fetch tree.
        [[ $# == 4 ]]
        unpack "$2" "$3" "$4"
        go mod verify
        go build -mod=readonly -trimpath -buildvcs=false -tags fs_embed \
            -ldflags '-s -w -X github.com/thomiceli/opengist/internal/config.OpengistVersion=v1.16.0' \
            -o opengist .
        check opengist "$expected"
        go test -mod=readonly -count=1 -tags fs_embed \
            ./internal/config ./internal/i18n ./internal/render ./internal/validator
        locks
        sha256sum opengist
        ;;
    *) echo 'Usage: build-opengist-1.16.sh [--account-cleanup] prepare|build SRC.tgz WEB.tgz NEW_DIR
       build-opengist-1.16.sh [--account-cleanup] source SRC.tgz WEB.tgz LOCK_DIR NEW_DIR' >&2; exit 2 ;;
esac
