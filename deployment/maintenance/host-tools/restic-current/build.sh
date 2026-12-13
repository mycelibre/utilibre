#!/bin/sh
set -eu
umask 077

if [ "$#" -ne 5 ]; then
  echo "Usage: $0 download|build RESTIC_SOURCE_TAR GO_SDK_TAR MODULE_CACHE OUTPUT_DIR" >&2
  exit 2
fi
phase=$1
case "$phase" in download|build) ;; *) exit 2 ;; esac
source_archive=$(realpath "$2")
compiler_archive=$(realpath "$3")
modules=$(realpath "$4")
output=$(realpath "$5")
test -d "$modules" && test -d "$output"
recipe=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
builder=sha256:942720fe0171599572cc00a947269179ed3eb7f0cfa5591dbb621766df35022b
commit=9c88ff768f10c192dc6a87619a65a16374080e33
binary_sha=56e7cf314162ecbad325e0d06ab3e20aba44301ffe634162a685df0e3d4eeadb
printf '%s  %s\n' bf31d82df3c2993248e21cca3e18e68345694d7a83d89f23c955779b23da5f5f "$source_archive" \
  174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91 "$compiler_archive" | sha256sum -c -

scratch=$(mktemp -d "${TMPDIR:-/dev/shm}/restic-current.XXXXXX")
trap 'rm -rf -- "$scratch"' EXIT
tar -xzf "$source_archive" -C "$scratch" --no-same-owner
tar -xzf "$compiler_archive" -C "$scratch" --no-same-owner
src=$scratch/restic-$commit
sdk=$scratch/go
cp "$recipe/go.mod" "$recipe/go.sum" "$src/"
docker_run() {
  docker run --rm --pull=never --read-only --cpus 1.5 --memory 2700m --memory-swap 2700m \
    --pids-limit 180 --cap-drop ALL --security-opt no-new-privileges --log-driver none \
    -e GOPATH=/tmp/gopath -e GOROOT=/sdk -e GOTOOLCHAIN=local -e GOTELEMETRY=off \
    -e GOWORK=off -e GOCACHE=/tmp/cache -e GOMODCACHE=/modules -e GOMAXPROCS=2 \
    -e CGO_ENABLED=0 -e HOME=/tmp/user -v "$sdk:/sdk:ro" -v "$src:/work:ro" -w /work "$@"
}
if [ "$phase" = download ]; then
  docker_run --network bridge --tmpfs /tmp:rw,exec,size=500m -v "$modules:/modules" \
    -e GOPROXY=https://proxy.golang.org -e GOSUMDB=sum.golang.org "$builder" sh -ec '
      mkdir -p "$HOME"
      /sdk/bin/go mod download
      /sdk/bin/go mod verify
    '
  exit
fi
test ! -e "$output/restic"
mkdir "$scratch/output"
docker_run --network none --tmpfs /tmp:rw,exec,size=2700m -e GOPROXY=off -e GOSUMDB=off \
  -v "$modules:/modules:ro" -v "$scratch/output:/output" "$builder" sh -ec '
    mkdir -p "$HOME"
    test "$(/sdk/bin/go version)" = "go version go1.27.5 linux/amd64"
    /sdk/bin/go mod verify
    /sdk/bin/go build -mod=readonly -trimpath -p 2 -ldflags="-s -w -X main.version=0.20.0+utilibre1" -o /output/restic ./cmd/restic
    /sdk/bin/go version -m /output/restic
  '
printf '%s  %s\n' "$binary_sha" "$scratch/output/restic" | sha256sum -c -
install -m 0755 "$scratch/output/restic" "$output/restic"
