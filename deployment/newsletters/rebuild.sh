#!/bin/sh
set -eu
src=/opt/utilibre/community-src/kill-the-newsletter-2.1.3
repo=/home/ubuntu/freetools
test "$(git -C "$src" rev-parse HEAD)" = c2d7cf8f7d9927fd19a36ea9beaf0ced67afcefc
for name in operator-copy.patch smtp-transport-errors.patch; do
  patch="$repo/deployment/newsletters/$name"
  if git -C "$src" apply --check "$patch" 2>/dev/null; then
    git -C "$src" apply "$patch"
  elif ! git -C "$src" apply --reverse --check "$patch" 2>/dev/null; then
    printf '%s\n' "Source differs from $name; use the pinned clean checkout." >&2
    exit 1
  fi
done
docker build -f "$repo/deployment/newsletters/Dockerfile" -t utilibre-newsletters:2.1.3-p2 "$src"
container=$(docker create utilibre-newsletters:2.1.3-p2)
trap 'docker rm "$container" >/dev/null' EXIT
docker cp "$container:/app/build/static/." /opt/utilibre/newsletters/assets/
