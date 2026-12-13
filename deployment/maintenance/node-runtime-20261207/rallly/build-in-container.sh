set -eu
export npm_config_cache=/npm-cache NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
export TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 HUSKY=0 NODE_OPTIONS=--max-old-space-size=3200
pnpm_exec() { npm exec --yes --package=pnpm@10.28.0 -- pnpm "$@"; }
pnpm_exec install --prod=false --frozen-lockfile --ignore-scripts --store-dir /appsrc/.pnpm-store --network-concurrency 8
export NEXT_PUBLIC_APP_VERSION=4.15.4 NEXT_PUBLIC_SELF_HOSTED=true SKIP_ENV_VALIDATION=1 API_BASE_URL= CIRCLE_NODE_TOTAL=2
pnpm_exec db:generate
pnpm_exec build
