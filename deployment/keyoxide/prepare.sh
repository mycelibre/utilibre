#!/bin/sh
# New, private, network-isolated candidate tree. See README for the input stage.
set -eu
umask 077
here=$(dirname "$(realpath "$0")")
archive=$(realpath -e "${1:?expected pinned upstream tarball}")
out=${2:?expected new absolute output directory}
for path in "$out" "$TMPDIR" "$npm_config_cache"; do
    case "$(realpath -m "$path")" in /var/tmp/codex/*) ;; *) exit 2 ;; esac
done
case "$out" in /*) ;; *) exit 2 ;; esac
test "$(node --version)" = v24.22.3
test "$(npm --version)" = 12.2.3
echo "51e73826f242da485d831fd99ed94207038dd81b7c916071175ff6ba75d8aad5  $archive" | sha256sum -c -
echo "38c8484abfd19e14e78b729e7797537070c2fbddb4643ca099a8763f00696c8e  $here/limited-providers.patch" | sha256sum -c -
mkdir "$out"
cd "$out"
mkdir app source
tar -xzf "$archive" -C app --strip-components=1 --no-same-owner
cd app
echo 'f7e6a34f4d3b91013be72a768549d314f651cc2b1c6f104eb6e6237627636e42  package-lock.json' | sha256sum -c -
git apply --check "$here/limited-providers.patch"
git apply "$here/limited-providers.patch"
export npm_config_offline=true npm_config_audit=false npm_config_fund=false
export NODE_OPTIONS=--max-old-space-size=1024 UV_THREADPOOL_SIZE=2
timeout 90 npm ci --offline --ignore-scripts --no-progress
timeout 120 npm run build
cd ..
mkdir source/integration
# Include the reviewed recipe and tests only, never local notes or overrides.
for file in limited-providers.patch prepare.sh README.md compose.yaml test.py browser.cjs Caddyfile.snippet nginx.conf Dockerfile; do
    test -f "$here/$file" && test ! -L "$here/$file" || exit 2
    cp "$here/$file" source/integration/
done
cp "$archive" source/upstream.tar.gz
# Ship source, exact dependencies (including build tools), licenses and integration.
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -cf source.tar source app
gzip -n -1 source.tar
mv source.tar.gz utilibre-source.tar.gz
mkdir runtime
cp -R app/dist app/static app/views app/content app/package.json app/LICENSE runtime/
chmod -R u=rwX,go=rX runtime
chmod 0644 utilibre-source.tar.gz
cp "$here"/Dockerfile "$here"/nginx.conf .
# Docker COPY preserves these modes. The gateway runs as UID 101.
chmod 0644 nginx.conf
find Dockerfile nginx.conf utilibre-source.tar.gz runtime -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > SHA256SUMS
