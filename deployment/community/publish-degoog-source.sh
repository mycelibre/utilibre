#!/bin/sh
set -eu
root=/home/ubuntu/freetools
source=/opt/utilibre/community-src/degoog
compose=${DEGOOG_SOURCE_COMPOSE:-$root/deployment/community/compose.evaluation.yaml}
revision=4a9bcc74f0fceaa33efbab4777f063274cce23d6
test "$(git -C "$source" rev-parse "$revision")" = "$revision"
stage=$(mktemp -d "${DEGOOG_SOURCE_STAGE_PARENT:-/opt/utilibre}/source-degoog-XXXXXX")
container=
archive_tmp=
cleanup() {
  if test -n "$container"; then docker rm "$container" >/dev/null; fi
  if test -n "$archive_tmp"; then rm -f "$archive_tmp"; fi
  rm -rf "$stage"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
git -C "$source" archive "$revision" | tar -x -C "$stage"
git -C "$stage" apply --check "$root/deployment/community/degoog-security.patch"
git -C "$stage" apply "$root/deployment/community/degoog-security.patch"
git -C "$stage" apply --check "$root/deployment/community/degoog-search-repair/bridge-and-status.patch"
git -C "$stage" apply "$root/deployment/community/degoog-search-repair/bridge-and-status.patch"
mkdir -p "$stage/utilibre-deployment" "$stage/utilibre-searx-engines"
cp "$root/deployment/community/configure-degoog.mjs" "$root/deployment/community/init-degoog.mjs" "$root/deployment/community/degoog-gateway.conf" "$root/deployment/community/check-degoog.mjs" "$stage/utilibre-deployment/"
cp "$compose" "$stage/utilibre-deployment/compose.evaluation.yaml"
cp "$root/deployment/community/check-degoog-settings.mjs" "$root/deployment/community/configure-degoog-search.mjs" "$root/deployment/community/check-degoog-search.mjs" "$stage/utilibre-deployment/"
cp -R "$root/deployment/community/degoog-search-repair" "$stage/utilibre-deployment/"
cp "$root/deployment/community/degoog-security.patch" "$root/deployment/maintenance/security-20261022/build-degoog.mjs" "$root/deployment/maintenance/security-20261022/build-degoog.sh" "$stage/utilibre-deployment/"
mkdir -p "$stage/utilibre-deployment/php-20261022"
for file in specs.mjs inputs.v1.json checks.mjs build.mjs check-degoog.mjs; do
 cp "$root/deployment/maintenance/php-20261022/$file" "$stage/utilibre-deployment/php-20261022/"
done
cp "$root/docs/records/degoog-settings-2026-10-09.md" "$root/docs/records/degoog-search-2026-10-09.md" "$stage/utilibre-deployment/"
cp "$root/docs/records/degoog-search-2026-11-09.md" "$stage/utilibre-deployment/"
# Include the exact rebuilt assets and security-patched dependency manifest/lock.
# The image contains application files only; never copy mounted runtime data.
image=${DEGOOG_SOURCE_IMAGE:-$(awk '/^  degoog:$/ { found=1; next }
  found && /^    image: / { print $2; exit }
  found && /^  [^ ]/ { exit }' "$compose")}
test -n "$image"
container=$(docker create --network none "$image")
docker cp "$container:/app/src/public/." "$stage/src/public/"
docker cp "$container:/app/package.json" "$stage/package.json"
tracked="$root/deployment/community/degoog-search-repair/security-dependencies"
cmp "$tracked/package.json" "$stage/package.json"
if docker cp "$container:/app/bun.lock" "$stage/bun.lock" 2>/dev/null; then
  cmp "$tracked/bun.lock" "$stage/bun.lock"
else
  cp "$tracked/bun.lock" "$stage/bun.lock"
fi
docker image inspect --format '{{.Id}}' "$image" > "$stage/utilibre-deployment/runtime-image.txt"
docker rm "$container" >/dev/null
container=
cp /opt/utilibre/community-src/degoog-searx-engines/*.traits.json /opt/utilibre/community-src/degoog-searx-engines/*.py /opt/utilibre/community-src/degoog-searx-engines/LICENSE /opt/utilibre/community-src/degoog-searx-engines/SOURCE.json "$stage/utilibre-searx-engines/"
archive=${DEGOOG_SOURCE_OUTPUT:-/opt/utilibre/toolbox-public/degoog-utilibre.tar.gz}
archive_tmp=$(mktemp "${archive}.XXXXXX")
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -czf "$archive_tmp" -C "$stage" .
chmod 644 "$archive_tmp"
mv "$archive_tmp" "$archive"
archive_tmp=
sha256sum "$archive"
