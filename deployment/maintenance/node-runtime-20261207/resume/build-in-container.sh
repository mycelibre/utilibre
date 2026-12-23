set -eu
export npm_config_cache=/npm-cache TURBO_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=4096
pnpm_exec() { npm exec --yes --package=pnpm@12.9.1 -- pnpm "$@"; }
# Mount the shared adapter from deployment/toolbox/markmap read-only in a standalone builder.
adapter=${DOMUTILS_ADAPTER:-$(dirname -- "$0")/../../../toolbox/markmap/domutils-compat.mjs}
adapter=$(realpath "$adapter")
[ "$(sha256sum < "$adapter" | cut -d' ' -f1)" = 70516ad50e14e5707c651c4c836f3ce01f25ed917652c48cd6a8cf11763c3668 ] || exit 1
apply_adapter() {
    node "$adapter" node_modules/.pnpm/domutils@4.1.2/node_modules/domutils
}
pnpm_exec install --frozen-lockfile --store-dir /pnpm-store --network-concurrency 8
apply_adapter
pnpm_exec turbo run build --filter=web --filter=server --force
pnpm_exec turbo prune server --docker --out-dir /staged/pruned
cp -a /staged/pruned/json/. /staged/
cp /staged/pruned/pnpm-lock.yaml /staged/pnpm-lock.yaml
cd /staged
pnpm_exec install --prod --frozen-lockfile --store-dir /pnpm-store --network-concurrency 8
apply_adapter
mkdir -p apps/web apps/server
cp -a /src/apps/web/dist /src/apps/web/dist-prerender apps/web/
cp -a /src/apps/server/dist apps/server/
