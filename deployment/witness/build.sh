#!/bin/sh
# Offline, disposable preparation only. See docs/records/witness-2026-12-16.md for the separate input step.
set -eu
umask 077
archive=$(realpath -e "${1:?expected the pinned Torchwood tarball}")
out=${2:?expected a new absolute candidate directory}
case "$out" in /*) ;; *) exit 2 ;; esac
case "$TMPDIR:$GOCACHE:$GOMODCACHE" in
    /var/tmp/codex/*:/var/tmp/codex/*:/var/tmp/codex/*) ;;
    *) echo 'Use isolated disk scratch and Go caches' >&2; exit 2 ;;
esac
export GOENV=off GOTELEMETRY=off GOTOOLCHAIN=local GOPROXY=off GOWORK=off
export CGO_ENABLED=0 GOMAXPROCS=2 GOMEMLIMIT=1000MiB GOFLAGS=
test "$(go version)" = 'go version go1.27.5 linux/amd64'
echo "28ccd18d286f794ecefd098834bc199acfbd9e479ddd68ac3636527b411157aa  $archive" | sha256sum -c -
adapter=$(realpath -e "$(dirname "$0")/render-vkey.go")
work=$(mktemp -d "$TMPDIR/build.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
tar --no-same-owner --strip-components=1 -C "$work" -xzf "$archive"
cd "$work"
sha256sum -c <<'CHECKSUM'
6df1242ff4e3d9f4f493b69e9c444d01cc501a617229997171a6a5ca81ce0b39  go.mod
bd2b371a43085932d0fa8aca3d6c03a6f624541a6cdb8983157603795736db68  go.sum
CHECKSUM
mkdir bin
go build -trimpath -buildvcs=false -mod=readonly -p 2 -o bin/ ./cmd/liteagent ./cmd/litewitness ./cmd/witnessctl
go build -trimpath -buildvcs=false -mod=readonly -p 2 -o bin/render-vkey "$adapter"
go test -trimpath -buildvcs=false -mod=readonly -p 2 -count=1 -timeout 90s ./cmd/witnessctl ./internal/witness
cp LICENSE go.mod go.sum bin/
cd bin
sha256sum liteagent litewitness witnessctl render-vkey LICENSE go.mod go.sum > SHA256SUMS
mkdir "$out"
cp -p ./* "$out/"
