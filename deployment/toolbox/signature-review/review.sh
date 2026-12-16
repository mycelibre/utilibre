#!/usr/bin/env bash
# No application or live data directory is required. Explicitly fetch two public inputs once.
set -euo pipefail
umask 022
here=$(cd -- "$(dirname -- "$0")" && pwd)
portal=$(realpath "$here/../../../portal")
[[ $# == 2 && ( $1 == --fetch || $1 == --check ) ]] || {
    echo 'Usage: review.sh --fetch NEW_INPUT_DIR | --check INPUT_DIR' >&2
    exit 2
}
inputs=$(realpath -m -- "$2")
base=/var/tmp/codex/bentopdf-review-$(date -u +%Y%m%d)
mkdir -p "$base"
d=$(mktemp -d "$base/run.XXXXXXXX")
trap 'rm -rf -- "$d"' EXIT
export TMPDIR="$d"
mkdir "$d/inputs"
if [[ $1 == --fetch ]]; then
    [[ ! -e $inputs && ! -L $inputs ]]
    revision=f638f8e4db66cb69dec35ca061ad89034dd62445
    fetch() {
        env -i PATH=/usr/bin:/bin curl -q --proto '=https' --fail --silent --show-error \
            --max-time 40 --max-filesize 500000 -o "$d/inputs/$2" "$1"
    }
    fetch "https://raw.githubusercontent.com/alam00000/bentopdf/$revision/src/js/logic/validate-signature-pdf.ts" validate-signature-pdf.ts
    fetch 'https://registry.npmjs.org/node-forge/-/node-forge-1.4.1.tgz' forge.tgz
else
    install -m 0644 "$inputs/"{validate-signature-pdf.ts,forge.tgz} "$d/inputs/"
fi
(cd "$d/inputs" && sha256sum --check <<'SOURCE'
1ebea7e18c64237ccaf132bd3b53da312ae74aea8b88c4b6d0ace840705e3b14  validate-signature-pdf.ts
SOURCE
)
# Same integrity field as the reviewed 2.8.11-p1 lock patch.
sri='w5/MfWaeMrpR/5ba6fZyAUTLSuE6aYz7H/3cYrqwZEmf5eQS3IaaLgJt4MBv7HglGFWmV22K8h4U18RJQmw/ow=='
grep -qF "sha512-$sri" "$here/../../maintenance/releases-20261111/bentopdf-dependencies.patch"
[[ $(openssl dgst -sha512 -binary "$d/inputs/forge.tgz" | openssl base64 -A) == "$sri" ]]
if [[ $1 == --fetch ]]; then
    mv -T -- "$d/inputs" "$inputs"
    exit 0
fi
[[ $EUID == 0 ]] || { echo 'Namespace privileges required on the isolated Linux host' >&2; exit 2; }
grep -qF "disabledTools:['validate-signature-pdf']" "$here/../prepare-bentopdf-airgap.mjs"
browser=$(realpath "${BENTO_HEADLESS_SHELL_DIR:?Set the path to the Playwright chrome-headless-shell directory}")
chmod 711 "$d"
mkdir "$d/node_modules" "$d/chrome" "$d/bin"
install -d -o nobody -g nogroup -m 0700 "$d/home" "$d/tmp"
install -m 0755 "$(command -v node)" "$d/bin/node"
cp -a "$portal/node_modules/"{playwright,playwright-core,typescript} "$d/node_modules/"
cp "$here/"{check,fixtures}.mjs "$d/"
tar -xOzf "$d/inputs/forge.tgz" package/dist/forge.min.js >"$d/inputs/forge.min.js"
unshare -nm --propagation private -- sh -ec '
    ip link set lo up
    mount --bind "$1/tmp" /tmp
    mount --bind "$2" "$1/chrome"
    mount -o remount,bind,ro "$1/chrome"
    cd "$1/tmp"
    exec /usr/sbin/runuser -u nobody -- env -i HOME="$1/home" TMPDIR="$1/tmp" \
        PATH="$1/bin:/usr/bin:/bin" timeout 45 node "$1/check.mjs" "$1/inputs" "$1/chrome/chrome-headless-shell"
' sh "$d" "$browser"
