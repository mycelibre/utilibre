#!/bin/sh
set -eu
deployment=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
version=v0.70.0
revision=571cd3f7c2a806a21ea25ab92040d5ff4eca4cb5
src=$(mktemp -d)
trap 'rm -rf -- "$src"' EXIT

git clone --branch "$version" --depth 1 https://github.com/cmintey/wishlist.git "$src"
test "$(git -C "$src" rev-parse HEAD)" = "$revision"
git -C "$src" apply "$deployment/release-0.70.0.patch"
python3 "$deployment/vendor-icons.py" "$src"
docker build --build-arg VERSION="$version" --build-arg SHA="$revision" \
    -t utilibre-wishlist:0.70.0-app-p3 "$src"
docker build --pull=false -f "$deployment/Dockerfile.runtime" \
    -t utilibre-wishlist:0.70.0-p4 "$deployment"

# Reapply the Bookworm backports verified against this application release.
packages=${WISHLIST_SECURITY_PACKAGES:-/opt/utilibre/maintenance/packages/wishlist-20261207}
context="$src/.utilibre-security"
mkdir -p "$context/packages"
cp "$deployment/security-packages.sha256" "$context/packages/SHA256SUMS"
while read -r digest archive; do
    cp "$packages/$archive" "$context/packages/$archive"
done < "$deployment/security-packages.sha256"
(cd "$context/packages" && sha256sum -c SHA256SUMS)
docker build --network=none --pull=false -f "$deployment/../maintenance/Dockerfile.debian-runtime-refresh" \
    --build-arg BASE_IMAGE=utilibre-wishlist:0.70.0-p4 --build-arg RUNTIME_USER=1000:1000 \
    -t utilibre-wishlist:0.70.0-p5 "$context"
