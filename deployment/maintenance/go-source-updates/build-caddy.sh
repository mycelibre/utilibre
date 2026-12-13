#!/bin/bash
# Run from a prepared source bundle with the Linux/amd64 Go SDK on PATH.
set -euo pipefail
out=$(realpath -m "${1:?supply an output executable path}")
cd "$(dirname "$0")/.."
export GOENV=off GOWORK=off GOTOOLCHAIN=local GOTELEMETRY=off CGO_ENABLED=0
export GOOS=linux GOARCH=amd64 GOAMD64=v1 GOFLAGS= GOEXPERIMENT= GOPROXY=off
test "$(go version)" = 'go version go1.27.5 linux/amd64'
sha256sum --check utilibre/input.sha256
test -z "$(find vendor -type l -print -quit)"
export LC_ALL=C
digest=$(find vendor -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum)
test "${digest%% *}" = 593e63665d759a1f76ef01428d2cd05b74c2b548fab434ed9e19e566b5782811
go build -p 2 -mod=vendor -trimpath -buildvcs=false -tags=nobadger,nomysql,nopgx \
  -ldflags='-s -w -buildid=' -o "$out" .
