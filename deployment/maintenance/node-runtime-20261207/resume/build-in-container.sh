set -eu
export npm_config_cache=/npm-cache TURBO_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=4096
pnpm_exec() { npm exec --yes --package=pnpm@12.9.1 -- pnpm "$@"; }
pnpm_exec install --frozen-lockfile --store-dir /pnpm-store --network-concurrency 8
pnpm_exec turbo run build --filter=web --filter=server --force
pnpm_exec turbo prune server --docker --out-dir /staged/pruned
cp -a /staged/pruned/json/. /staged/
cp /staged/pruned/pnpm-lock.yaml /staged/pnpm-lock.yaml
cd /staged
pnpm_exec install --prod --frozen-lockfile --store-dir /pnpm-store --network-concurrency 8
mkdir -p apps/web apps/server
cp -a /src/apps/web/dist /src/apps/web/dist-prerender apps/web/
cp -a /src/apps/server/dist apps/server/
