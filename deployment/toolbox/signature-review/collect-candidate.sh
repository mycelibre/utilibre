#!/usr/bin/env bash
# Copy pinned, public sources into a fresh root-owned directory. Only the two explicit fetch modes use the network.
set -euo pipefail
umask 022
[[ $EUID == 0 && ( ( ${1:-} =~ ^--(trial-)?fetch$ && $# == 3 ) || ( ${1:-} =~ ^--(trial-)?cached$ && $# == 4 ) ) ]] || {
    echo 'Usage: collect-candidate.sh --[trial-]fetch LOCAL_SOURCE NEW_WORK | --[trial-]cached LOCAL_SOURCE NEW_WORK PRIOR_WORK' >&2
    exit 2
}
here=$(realpath "$(dirname "$0")")
project=$(realpath "$here/../../..")
src=$(realpath -e "$2")
d=$(realpath -m "$3")
[[ $d =~ ^/var/tmp/codex/bento-[A-Za-z0-9-]+(/candidate)?$ ]]
mkdir -m 0711 "$d"
(( $(df -Pk "$d" | awk 'END {print $4}') >= 8388608 ))
install -d "$d"/{in,assets,sandbox/node_modules,node/bin,node/lib/node_modules}
install -d -o nobody -g nogroup -m 0700 "$d"/{work,home,tmp,npm,deps}
export TMPDIR="$d/tmp" npm_config_cache="$d/npm"
printf '127.0.0.1 localhost\n::1 localhost\n' >"$d/hosts"
printf 'nobody:x:65534:65534:nobody:/home/test:/usr/sbin/nologin\n' >"$d/passwd"
printf 'nogroup:x:65534:\n' >"$d/group"
[[ $(node --version) == v24.22.3 && $(npm --version) == 12.2.3 ]]
install -m 0755 "$(command -v node)" "$d/node/bin/node"
cp -a "$(npm root -g)/npm" "$d/node/lib/node_modules/"
ln -s ../lib/node_modules/npm/bin/npm-cli.js "$d/node/bin/npm"
cp -a "$project/portal/node_modules/"{playwright,playwright-core,typescript} "$d/sandbox/node_modules/"
cp "$here/"{check-page,fixtures,prepare-candidate}.mjs "$d/sandbox/"
cp "$here/../"{prepare-bentopdf-airgap.mjs,prepare-bentopdf-seo.mjs,build-bentopdf.mjs,bentopdf-runtime-lock.json,security-offline.conf} "$d/in/"
cp "$here/../../maintenance/releases-20261111/"{bentopdf-dependencies.patch,bentopdf-release.json} "$d/in/"
revision=f638f8e4db66cb69dec35ca061ad89034dd62445
if [[ -f $src ]]; then
    cp "$src" "$d/in/source.tar"
else
    timeout 90 env -i PATH=/usr/bin:/bin TMPDIR="$TMPDIR" GIT_NO_LAZY_FETCH=1 \
        git -c safe.directory="$src" -C "$src" archive --format=tar "$revision" >"$d/in/source.tar"
fi
(cd "$d/in" && sha256sum --check <<'PINS'
23f879dd35051a84809287642d93bb19f3b0a595c8a39aab98570d3dba7a20c4  source.tar
42fb48477d4265165d9c9483997ce45bc49ec4bc468734192748ac89ec0ebe06  bentopdf-runtime-lock.json
PINS
)
fetch=0
if [[ $1 == --fetch || $1 == --trial-fetch ]]; then
    fetch=1
    download() {
        env -i PATH=/usr/bin:/bin curl -q --proto '=https' --fail --silent --show-error \
            --max-time 45 --max-filesize "$3" --output "$2" "$1"
    }
    download https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz "$d/in/xlsx.tgz" 3000000
    while read -r url hash bytes; do
        download "$url" "$d/assets/$hash" "$bytes"
    done < <(node -e 'for(const {url, sha256, bytes} of require(process.argv[1])) console.log(url, sha256, bytes)' "$d/in/bentopdf-runtime-lock.json")
else
    prior=$(realpath -e "$4")
    [[ $prior =~ ^/var/tmp/codex/bento-[A-Za-z0-9-]+(/candidate)?$ && $prior != "$d" ]]
    cp "$prior/in/xlsx.tgz" "$d/in/"
    cp "$prior/assets/"* "$d/assets/"
    cp -a "$prior/npm/_cacache" "$d/npm/"
fi
phase=warm-cache
if [[ $1 == --trial-* ]]; then
    phase=trial-warm-cache
    install -d -o nobody -g nogroup -m 0700 "$d/trial-deps"
    cp "$here/"{forge-1.4.5.patch,trust-copy.patch} "$d/in/"
    cp "$here/check-workflows.mjs" "$d/sandbox/"
    cp "$here/../"{check-pdf-tools.mjs,pdf-parser-input.mjs,pdf-parser-input.json,nginx.conf} "$d/in/"
    cp "$project/portal/public/examples/"{scan-en.pdf,scan-es.pdf,pdf-en-a.pdf,pdf-en-b.pdf} "$d/in/"
    (cd "$d" && node "$here/collect-alpine.mjs" "$1" "${prior:-}")
fi
# Only a lockfile install with scripts disabled runs here. No user env, credentials or application runtime.
cd "$d"
timeout -k 5 205 setpriv --reuid=65534 --regid=65534 --clear-groups --bounding-set=-all --no-new-privs \
    env -i HOME="$d/home" TMPDIR="$d/tmp" PATH="$d/node/bin:/usr/bin" BENTO_FETCH="$fetch" \
      npm_config_cache="$d/npm" npm_config_update_notifier=false node sandbox/prepare-candidate.mjs "$phase"
