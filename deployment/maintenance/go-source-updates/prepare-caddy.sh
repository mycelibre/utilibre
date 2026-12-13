#!/bin/bash
# Prepare a new source directory from the official Caddy 2.11.7 buildable archive.
set -euo pipefail
archive=$(realpath "${1:?supply the Caddy 2.11.7 buildable tar.gz}")
out=$(realpath -m "${2:?supply a new source directory}")
recipe=$(cd "$(dirname "$0")" && pwd)
export GOENV=off GOWORK=off GOTOOLCHAIN=local GOTELEMETRY=off CGO_ENABLED=0
export GOOS=linux GOARCH=amd64 GOAMD64=v1 GOFLAGS= GOEXPERIMENT=
export GOSUMDB=sum.golang.org GOPRIVATE='' GONOSUMDB=''
test "$(go version)" = 'go version go1.27.5 linux/amd64'
printf '%s  %s\n' 44feb4e169c960d39b3e38d3c6401c467283db667e96c8388cd8109066522dfc "$archive" | sha256sum --check
mkdir "$out"
cd "$out"
mkdir utilibre
tar -xzf "$archive" ./main.go ./AUTHORS ./LICENSE ./README.md ./resource_windows_amd64.syso ./resource_windows_arm64.syso
cp "$recipe"/caddy-locks/{go.mod,go.sum} .
cp "$recipe/caddy-locks/input.sha256" utilibre/
cp "$recipe/build-caddy.sh" utilibre/
sha256sum --check utilibre/input.sha256
go mod vendor
go mod verify
sha256sum --check utilibre/input.sha256
