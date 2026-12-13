#!/bin/sh
# Build the two programs from an unpacked Wakapi corresponding-source archive.
set -eu
out=$(realpath "${1:?supply an existing output directory}")
test -d "$out"
cd "$(dirname "$0")/.."
export GOENV=off GOWORK=off GOTOOLCHAIN=local GOTELEMETRY=off
export CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOAMD64=v1 GOFLAGS=-trimpath
unset GOEXPERIMENT
test "$(go version)" = 'go version go1.27.5 linux/amd64'
sha256sum -c utilibre/module-locks.sha256
go mod download
go mod verify
export GOPROXY=off
export GOEXPERIMENT=jsonv2
go test -p 2 -mod=readonly -count=1 ./utils ./helpers ./config
go test -p 2 -mod=readonly -count=1 -run '^TestLoginHandlerTestSuite$/(TestGetOidcLogin_Redirect|TestGetOidcLoginCallback_Success|TestGetOidcLoginCallback_Success_CreateUser_CustomUsernameClaim)$' ./routes
go build -p 2 -mod=readonly -ldflags '-s -w' -o "$out/wakapi" main.go
unset GOEXPERIMENT
go build -p 2 -mod=readonly -ldflags '-s -w' -o "$out/healthcheck" scripts/healthcheck.go
sha256sum -c utilibre/module-locks.sha256
