#!/bin/sh
# Reproduce the released static Linux helper using the reviewed source and SDK.
set -eu
umask 077
if [ "$#" -ne 3 ]; then
  echo "Usage: $0 GOSU_SOURCE_TAR GO_SDK_TAR NEW_OUTPUT_FILE" >&2
  exit 2
fi
recipe=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
source_archive=$(realpath "$1")
sdk_archive=$(realpath "$2")
output=$(realpath -m "$3")
test ! -e "$output"
printf '%s  %s\n' cd9719b775dbfedae53923c9b0dc792b66d42c51e0b36652ed6f747fbadc0164 "$source_archive" \
  174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91 "$sdk_archive" | sha256sum -c -
scratch=$(mktemp -d "${TMPDIR:-/dev/shm}/gosu-current.XXXXXXXX")
trap 'chmod -R u+w "$scratch" && rm -rf -- "$scratch"' EXIT
tar -xzf "$sdk_archive" --no-same-owner -C "$scratch"
tar -xzf "$source_archive" --no-same-owner -C "$scratch"
cd "$scratch/gosu-1.19"
cp "$recipe/go.mod" "$recipe/go.sum" .
export GOROOT="$scratch/go" GOMODCACHE="$scratch/modules" GOCACHE="$scratch/cache" GOPATH="$scratch/path"
export GOENV=off GOWORK=off GOTOOLCHAIN=local GOTELEMETRY=off CGO_ENABLED=0
export GOOS=linux GOARCH=amd64 GOAMD64=v1 GOMAXPROCS=2 GOFLAGS= GOEXPERIMENT=
export GOPROXY=https://proxy.golang.org GOSUMDB=sum.golang.org GOPRIVATE= GONOPROXY= GONOSUMDB=
export GOTMPDIR="$scratch"
go="$GOROOT/bin/go"
test "$("$go" version)" = 'go version go1.27.5 linux/amd64'
"$go" mod download
cmp go.mod "$recipe/go.mod"
cmp go.sum "$recipe/go.sum"
export GOPROXY=off
"$go" mod verify
"$go" build -mod=readonly -trimpath -buildvcs=false -ldflags='-w -buildid=' -o "$scratch/gosu" .
printf '%s  %s\n' f851bc16d0ff5b4306006112e4daca42442a1b3c8513590507b539a6951cdce7 "$scratch/gosu" | sha256sum -c -
"$go" version -m "$scratch/gosu"
"$scratch/gosu" --version
# Publish only the validated executable. A concurrent caller's output wins.
pending=$(mktemp "$(dirname "$output")/.gosu.XXXXXXXX")
trap 'rm -f -- "$pending"; chmod -R u+w "$scratch" && rm -rf -- "$scratch"' EXIT
install -m 0755 "$scratch/gosu" "$pending"
ln -T -- "$pending" "$output"
