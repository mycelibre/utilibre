set -eu
export npm_config_cache=/npm-cache NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
export TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 HUSKY=0 NODE_OPTIONS=--max-old-space-size=3200
pnpm_exec() { npm exec --yes --package=pnpm@10.28.0 -- pnpm "$@"; }
# The self-hosted web build uses the reviewed workspace without the docs CLI.
# Refuse to silently resolve the full documentation dependency tree.
check_inputs() {
sha256sum -c - <<'PINS'
da7559367ea3a92cf9d15859d5785fae42e973551689e58ff0477078670fd31b  package.json
a1946e0013a27b6c3f5d61681d4172fd31c18f4e8c2b6dea3dae5c89f80bfc35  apps/web/package.json
2e088e24f5e1d18f5d3634a8debdd1d17ea562daaa8ff78c618b55f32b06892f  pnpm-workspace.yaml
95ce71c7dad49ccfd333bbe221cd3ba87fa93c311d30951b8ab9e4c2b46e5b0f  pnpm-lock.yaml
PINS
}
if [ "${1-}" = --prepare ]; then
    [ "$#" -eq 3 ] && [ "$(id -u)" -ne 0 ] && [ ! -S /var/run/docker.sock ] || exit 2
    umask 077
    unset TAR_OPTIONS
    here=$(cd -- "$(dirname -- "$0")" && pwd -P)
    [ -f "$2" ] && [ ! -L "$2" ] || exit 2
    [ "$(sha256sum < "$2" | cut -d' ' -f1)" = 255274d9f1351b6bde1a9d8d56f0246fc559baf58fb468ffa54892263340636c ] || exit 1
    mkdir -m 700 -- "$3"
    tar -xzf "$2" -C "$3" --strip-components=1 --no-same-owner
    install -m 644 -- "$here/package.json" "$here/pnpm-lock.yaml" "$here/pnpm-workspace.yaml" "$3/"
    install -m 644 -- "$here/web-package.json" "$3/apps/web/package.json"
    cd -- "$3"
    check_inputs
    exit 0
fi
[ "$#" -eq 0 ] || exit 2
check_inputs
pnpm_exec install --prod=false --frozen-lockfile --ignore-scripts --store-dir /appsrc/.pnpm-store --network-concurrency 8
export NEXT_PUBLIC_APP_VERSION=4.15.4 NEXT_PUBLIC_SELF_HOSTED=true SKIP_ENV_VALIDATION=1 API_BASE_URL= CIRCLE_NODE_TOTAL=2
pnpm_exec db:generate
pnpm_exec build
