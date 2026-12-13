#!/bin/sh
set -eu

export PROTOCOL_HEADER=x-forwarded-proto
export HOST_HEADER=x-forwarded-host
export DATABASE_URL="file:/usr/src/app/data/prod.db"
export PUBLIC_DEFAULT_CURRENCY=${DEFAULT_CURRENCY:-USD}
export BODY_SIZE_LIMIT=${MAX_IMAGE_SIZE:-5000000}

pnpm prisma migrate deploy
pnpm prisma db seed
pnpm db:patch

caddy start --config /usr/src/app/Caddyfile
exec node build
