#!/usr/bin/env bash
# Explicitly fetch fixtures, check the tracked archive, or prepare a separate candidate.
# Only namespace setup requires root. Package manager, compiler, tests run as nobody.
set -euo pipefail
umask 022
here=$(cd -- "$(dirname -- "$0")" && pwd)
portal=$(realpath "$here/../../portal")
revision=a09c33de417c4ed8f6ab4c621f0f802168dc910f
trust=6a62ad7e16296be02d5700aa63a2dc155e973b4e
mode=${1:-}
[[ $# == 2 && "$mode" =~ ^--(fetch-fixtures|check|prepare)$ ]] || {
    echo 'Usage: build.sh --fetch-fixtures NEW_DIR | --check FIXTURES_DIR | --prepare NEW_ARCHIVE' >&2
    exit 2
}
dest=$(realpath -m -- "$2")
if [[ $mode == --check ]]; then
    [[ -d $dest ]]
else
    [[ ! -e $dest && ! -L $dest ]] || { echo 'Output already exists' >&2; exit 2; }
fi
base=/var/tmp/codex/c2pa-$(date -u +%Y%m%d)
mkdir -p "$base"
d=$(mktemp -d "$base/run.XXXXXXXX")
trap 'rm -rf -- "$d"' EXIT
export TMPDIR="$d" npm_config_cache="$d/npm" XDG_CACHE_HOME="$d/cache"
fetch() {
    env -i PATH=/usr/bin:/bin curl -q --proto '=https' --fail --silent --show-error \
        --max-time 100 --max-filesize 50000000 --output "$d/$2" "$1"
    verify "$3" "$d/$2"
}
verify() {
    printf '%s  %s\n' "$1" "$2" | sha256sum --check --status || {
        echo "Input digest mismatch for $(basename "$2")" >&2
        exit 1
    }
}
if [[ $mode == --fetch-fixtures || $mode == --check ]]; then
    mkdir "$d/fixtures"
    while read -r sha name; do
        if [[ $mode == --fetch-fixtures ]]; then
            fetch "https://media.githubusercontent.com/media/contentauth/verify-site/$revision/e2e/fixtures/$name" "fixtures/$name" "$sha"
        else
            install -m 0644 "$dest/$name" "$d/fixtures/$name"
            verify "$sha" "$d/fixtures/$name"
        fi
    done <<'FIXTURES'
c130042bb4c45f84f51e5ec024b4454f1d9307fcdb14aa0f9663db9f0f54cb27 CAICAI.jpg
0f6c523dfb83694984e228e8e10336d5c35c7d7e083c033a62ce7f21771852b3 CAICAI.png
6ef882f56307f114d1c7c72d50f1308039ab623ad586e67c8caa42d1c6dca781 LR_PS_expc_CAI.jpg
031437e3d51c4320d2b2425cc5a33ff58f6e0ee34f66290cd93b7ea493c57813 firefly-labradoodle.jpg
FIXTURES
    if [[ $mode == --fetch-fixtures ]]; then
        mv -T -- "$d/fixtures" "$dest"
        exit 0
    fi
fi
[[ $EUID == 0 ]] || { echo 'Use a disposable Linux build host with namespace privileges' >&2; exit 2; }
chmod 711 "$d"
mkdir "$d/bin"
install -m 0755 "$(command -v node)" "$d/bin/node"
install -d -o nobody -g nogroup -m 0700 "$d/home" "$d/tmp" "$d/src" "$d/out"
runner=(/usr/sbin/runuser -u nobody -- env -i HOME="$d/home" PATH="$d/bin:/usr/bin:/bin"
    CI=1 PNPM_HOME="$d/home/pnpm" TMPDIR="$d/tmp" npm_config_cache="$d/home/npm"
    npm_config_update_notifier=false npm_config_fund=false npm_config_audit=false
    BASE_PATH=/credentials VITE_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0)
offline() {
    unshare -nm --propagation private -- sh -ec '
        mount --bind "$1/tmp" /tmp
        if [ -n "$2" ]; then
            ip link set lo up
            mount --bind "$2" "$1/chrome"
            mount -o remount,bind,ro "$1/chrome"
        fi
        cd "$1/src"
        shift 2
        exec "$@"
    ' sh "$d" "$browser" "${runner[@]}" "$@"
}
browser=''
if [[ $mode == --check ]]; then
    (cd "$portal" && sha256sum --check credentials-assets.tar.gz.sha256)
    browser=$(realpath "${C2PA_HEADLESS_SHELL_DIR:?Set the path to the Playwright chrome-headless-shell directory}")
    mkdir "$d/chrome" "$d/node_modules"
    cp -a "$portal/node_modules/"{playwright,playwright-core} "$d/node_modules"
    cp "$here/check.mjs" "$d/"
    install -m 0644 "$portal/credentials-assets.tar.gz" "$d/site.tar.gz"
    offline tar -xzf "$d/site.tar.gz"
    offline timeout 80 node "$d/check.mjs" "$d/src" "$d/fixtures" "$d/chrome/chrome-headless-shell"
    exit 0
fi

free -g
[[ $(free -g | awk '/^Mem:/{print $7}') -ge 12 && $(df -Pk "$d" | awk 'NR==2{print $4}') -gt 3000000 ]]
[[ $("$d/bin/node" --version) == v24.22.3 ]] || { echo 'Expected Node v24.22.3' >&2; exit 2; }
fetch "https://codeload.github.com/contentauth/verify-site/tar.gz/$revision" verify.tgz \
    36c647ab751fbbbd60c8f1cd5cc36ad6d4909aec0f96c60be89e768732e2e7e3
fetch 'https://registry.npmjs.org/pnpm/-/pnpm-10.14.0.tgz' pnpm.tgz \
    297534e65d5842450539c1e8022c8831ab5e1fe2eb74664787a815519542d620
trust_url="https://raw.githubusercontent.com/c2pa-org/conformance-public/$trust/trust-list"
fetch "$trust_url/C2PA-TRUST-LIST.pem" C2PA-TRUST-LIST.pem \
    62673a9e68e30f953eda65b4171e980ee111e1f12385989b1230fdfe787bfae8
fetch "$trust_url/C2PA-TSA-TRUST-LIST.pem" C2PA-TSA-TRUST-LIST.pem \
    eca8347ee71e31d226e00c85b15aca356116fefe6c26ed8c0ee1f954115b1990
cp "$here/"{local.patch,assemble.py} "$d/"
install -d -o nobody -g nogroup "$d/pnpm"
ln -s "$d/pnpm/bin/pnpm.cjs" "$d/bin/pnpm"
offline tar --strip-components=1 -C "$d/pnpm" -xzf "$d/pnpm.tgz"
offline tar --strip-components=1 --exclude='*/etc/packages/*.tgz' -xzf "$d/verify.tgz"
verify 4361b3b73d960766b02f8931b8b6b6195bbc01296527457b4107381c16365a60 "$d/src/pnpm-lock.yaml"
offline git apply --check --whitespace=nowarn "$d/local.patch"
offline git apply --whitespace=nowarn "$d/local.patch"
offline git apply --check --reverse --whitespace=nowarn "$d/local.patch"
verify 1d45d446bbadeae80cc7cd42bb1ad5a0ae7caf864068c233faae4e090ec5e85d "$d/src/pnpm-lock.yaml"
# Only pnpm's frozen dependency fetch has network. No lifecycle scripts.
(cd "$d/src" && "${runner[@]}" timeout 240 pnpm install --frozen-lockfile --ignore-scripts \
    --registry=https://registry.npmjs.org/ --fetch-retries=1 --network-concurrency=10 \
    --child-concurrency=2 --reporter=append-only)
offline cp "$d"/C2PA-*.pem static/trust/
offline cp node_modules/@contentauth/c2pa-web/dist/resources/c2pa_bg.wasm static/c2pa.wasm
offline cp node_modules/@contentauth/c2pa-web/dist/c2pa_worker.js static/c2pa-worker.js
verify ca46c6691b01385870098ba8f52c907e1375bdf3588c651e6efad0305a930dcc "$d/src/static/c2pa.wasm"
verify d93e49f86da4c54d1601c0d8e8bae06863f7436927bd045d725b845f801366c8 "$d/src/static/c2pa-worker.js"
[[ $(free -g | awk '/^Mem:/{print $7}') -ge 12 ]]
offline timeout 130 pnpm run build:site
offline python3 -IB "$d/assemble.py" "$d/src" "$d/out/dist"
offline tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --mode='u=rwX,go=rX' \
    -C "$d/out/dist" -cf - . | gzip -n -9 >"$d/archive"
set -C
cat "$d/archive" >"$dest"
sha256sum "$dest"
cmp -s "$dest" "$portal/credentials-assets.tar.gz" || { echo 'Candidate bytes differ, review before replacing the packaged assets.' >&2; exit 1; }
