ARG BASE=utilibre-rsshub:css-what-paired-20261211
FROM ${BASE}
ARG LOCK_SHA256
RUN --network=none --mount=type=bind,target=/tmp/inputs <<'SH'
set -eu
cd /tmp/inputs
sha256sum -c SHA256SUMS
printf '%s  %s\n' "$LOCK_SHA256" /app/pnpm-lock.yaml | sha256sum -c
root=/app/node_modules/.pnpm
before="$root/cross-spawn@7.0.6"
after="$root/cross-spawn@7.1.1"
edge="$root/cross-env@10.1.0/node_modules/cross-spawn"
test "$(find /app/node_modules -type l -lname '*cross-spawn@7.0.6*' -print)" = "$edge"
test "$(readlink "$edge")" = ../../cross-spawn@7.0.6/node_modules/cross-spawn
test "$(node -p "require('$edge/package.json').version")" = 7.0.6
test ! -e "$after"
mv -- "$before" "$after"
pkg="$after/node_modules/cross-spawn"
rm -r -- "$pkg"
install -d -m 0755 "$pkg"
tar -xzf cross-spawn-7.1.1.tgz --strip-components=1 --no-same-owner -C "$pkg"
ln -sfn ../../cross-spawn@7.1.1/node_modules/cross-spawn "$edge"
test "$(node -p "require('$edge/package.json').version")" = 7.1.1
install -m 0644 pnpm-lock.yaml /app/pnpm-lock.yaml
SH
