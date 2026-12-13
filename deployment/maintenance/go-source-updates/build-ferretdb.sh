#!/bin/sh
set -eu
cd "$(dirname "$0")"
out=${1:?supply an absolute output filename}
case "$out" in /*) ;; *) echo 'Expected an absolute output filename' >&2; exit 2 ;; esac
test ! -e "$out"
export GOTOOLCHAIN=local GOTELEMETRY=off CGO_ENABLED=0 GOAMD64=v1 GOFLAGS=-mod=readonly GOWORK=off
test "$(go version)" = 'go version go1.26.12 linux/amd64'
go mod download
go mod verify
mkdir -p .git
go test -p 1 ./internal/mcp -run '^TestUtilibre' -count=1
go test -p 1 ./build/version ./internal/util/ctxutil ./internal/util/hex ./internal/util/logging ./internal/util/observability ./internal/util/xiter
go build -p 1 -buildvcs=false -trimpath -ldflags='' -o "$out" ./cmd/ferretdb
