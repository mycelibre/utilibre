set -eu
export npm_config_cache=/npm-cache NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
export TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 HUSKY=0 NODE_OPTIONS=--max-old-space-size=3200
pnpm_exec() { npm exec --yes --package=pnpm@10.28.0 -- pnpm "$@"; }
# The self-hosted web build uses the reviewed workspace without the docs CLI.
# Refuse to silently resolve the full documentation dependency tree.
check_inputs() {
sha256sum -c - <<'PINS'
41a442c41e5c1388b00f34c59b814b6c491953a50dcfc0d8d5fa49a93a85627e  package.json
a1946e0013a27b6c3f5d61681d4172fd31c18f4e8c2b6dea3dae5c89f80bfc35  apps/web/package.json
2e088e24f5e1d18f5d3634a8debdd1d17ea562daaa8ff78c618b55f32b06892f  pnpm-workspace.yaml
589b81e801699727e3defd6ed95112c441b5222f2839f69a0a8d289bb20ab41f  pnpm-lock.yaml
83c5769b9642f8f46f9132b78f86b9d371b07fe83061673a79f756177d425986  apps/web/next.config.ts
b8270f675f911e30d0a07a029122f58d37f7b9997785017e668c5e12579fb914  apps/web/src/app/[locale]/(auth)/login/components/oidc-auto-sign-in.tsx
7f7896a840421c4635a64de388e7bcc667d7bd20020868ea316b4a0b378cac31  apps/web/src/features/auth/components/login-with-oidc.tsx
c3555ead792feea220e597ba77ec724896b5efa923a248b02015c187a5e10085  apps/web/src/lib/auth-client.ts
4ca4f146f08a7ae6d8e4b4f9719b112eba65736a20b7327e5caabcf0433e7587  apps/web/src/lib/auth.ts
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
    sha256sum -c - <<'ORIGINAL'
6ccf6c0f8a621379bcb8a3a2e699abd6e0a84d938527f5571ad6d3ed38880764  apps/web/next.config.ts
1c7043a42f2862df4dda4852a6dab2ac95e20b1d002b35f0e716cc95f55b8682  apps/web/src/app/[locale]/(auth)/login/components/oidc-auto-sign-in.tsx
b3a36098f21a3b4d6c9032303abcbd2af49d137e385822110433e32cae2a53c1  apps/web/src/features/auth/components/login-with-oidc.tsx
3969d25f71f074f1889f7ec69cf35b2f4b082f0654c05723a60b59c927c2d3d7  apps/web/src/lib/auth-client.ts
caf4824611f576dd9404371d6ba296183e57c602063abf37de62b12c159268df  apps/web/src/lib/auth.ts
ORIGINAL
    patch="$here/better-auth-1.7.patch"
    [ -f "$patch" ] && [ ! -L "$patch" ] || exit 1
    [ "$(sha256sum < "$patch" | cut -d' ' -f1)" = 1e75220105c75e3120d51f348637149ea0f40c7a1c0311872630d53114779fe9 ] || exit 1
    git apply --whitespace=error --check "$patch"
    git apply --whitespace=error "$patch"
    check_inputs
    exit 0
fi
[ "$#" -eq 0 ] || exit 2
check_inputs
# Mount the shared adapter from deployment/toolbox/markmap read-only in a standalone builder.
adapter=${DOMUTILS_ADAPTER:-$(dirname -- "$0")/../../../toolbox/markmap/domutils-compat.mjs}
adapter=$(realpath "$adapter")
[ "$(sha256sum < "$adapter" | cut -d' ' -f1)" = 70516ad50e14e5707c651c4c836f3ce01f25ed917652c48cd6a8cf11763c3668 ] || exit 1
apply_adapter() {
    node "$adapter" node_modules/.pnpm/domutils@4.1.2/node_modules/domutils
}
pnpm_exec install --prod=false --frozen-lockfile --ignore-scripts --store-dir /appsrc/.pnpm-store --network-concurrency 8
apply_adapter
export NEXT_PUBLIC_APP_VERSION=4.15.4 NEXT_PUBLIC_SELF_HOSTED=true SKIP_ENV_VALIDATION=1 API_BASE_URL= CIRCLE_NODE_TOTAL=2
pnpm_exec db:generate
# Next loads the auth configuration during prerender. Use an ephemeral
# build-only value, never a secret from a deployed instance.
SECRET_PASSWORD=$(node -p 'require("node:crypto").randomBytes(42).toString("base64url")')
export SECRET_PASSWORD
pnpm_exec --filter @rallly/web exec tsc --noEmit --pretty false
pnpm_exec build
