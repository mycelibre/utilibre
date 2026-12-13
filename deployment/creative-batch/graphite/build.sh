#!/bin/sh
set -eu

revision=7477cd2fab315494e4c2613bc446c707733e6e7b
tabler_hash='sha512-ngGMQcduaI9os/6YY7tcWaJamGBNSwZXdpPtfuqw+zV42//tb1JFMZNqJoFeXnLQU9EwHqX9UfR9vxUodNKZkg=='
integration=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
checkout=$(CDPATH= cd -- "$1" && pwd)
fonts=$(CDPATH= cd -- "$2" && pwd)
brand=$(CDPATH= cd -- "$3" && pwd)
output=$4
test "$(git -C "$checkout" rev-parse HEAD)" = "$revision"
test ! -e "$output"
mkdir -p "$output"
output=$(CDPATH= cd -- "$output" && pwd)

git -C "$checkout" archive HEAD > "$output/upstream.tar"
mkdir "$output/source" "$output/tabler"
tar -xf "$output/upstream.tar" -C "$output/source"
source=$output/source
git -C "$source" init --quiet
git -C "$source" apply --check "$integration/engine.patch"
git -C "$source" apply "$integration/engine.patch"

mkdir -p "$source/frontend/public/fonts"
cp "$fonts/Lato-Regular.ttf" "$fonts/OFL.txt" "$source/frontend/public/fonts/"
(
    cd "$source/frontend/public/fonts"
    printf '%s  %s\n' \
        d636e4683231f931eda222d588e944d082bfd3bdba02f928bee461c0f185b251 Lato-Regular.ttf \
        74ba064d03f1f1c4a952da936c3eb71866c34404916734de3cae73b34357e59e OFL.txt |
        sha256sum --check
)
cat > "$source/frontend/public/fonts/catalog.json" <<'JSON'
{"items":[{"family":"Lato","variants":["regular"],"files":{"regular":"https://graphite.utilibre.org/fonts/Lato-Regular.ttf"}}]}
JSON
printf '%s\n' '@font-face{font-family:Lato;src:url(Lato-Regular.ttf);font-weight:400;font-style:normal}' > "$source/frontend/public/fonts/preview.css"

(
    cd "$output/tabler"
    npm pack @tabler/icons@3.55.0 --ignore-scripts --silent
    archive=tabler-icons-3.55.0.tgz
    digest=sha512-$(openssl dgst -sha512 -binary "$archive" | openssl base64 -A)
    test "$digest" = "$tabler_hash"
    tar -xf "$archive"
)
python3 "$integration/replace-icons.py" "$source/frontend" "$output/tabler/package" "$brand"

(
    cd "$source/frontend"
    npm ci --ignore-scripts --no-audit
)
export CARGO_TARGET_DIR="$output/rust-target"
export CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0
GRAPHITE_GIT_COMMIT_HASH=$revision
GRAPHITE_GIT_COMMIT_DATE=$(git -C "$checkout" log -1 --format=%cI "$revision")
export GRAPHITE_GIT_COMMIT_HASH GRAPHITE_GIT_COMMIT_DATE
(
    cd "$source"
    cargo build --locked --lib --package graphite-wasm-wrapper \
        --target wasm32-unknown-unknown --no-default-features --features web \
        --jobs "${GRAPHITE_BUILD_JOBS:-4}"
    wasm-bindgen --target web --out-name graphite_wasm_wrapper --out-dir frontend/wrapper/pkg \
        "$CARGO_TARGET_DIR/wasm32-unknown-unknown/debug/graphite_wasm_wrapper.wasm"
    wasm=frontend/wrapper/pkg/graphite_wasm_wrapper_bg.wasm
    wasm-opt --all-features -Oz --strip-dwarf "$wasm" -o "$wasm.optimized"
    mv "$wasm.optimized" "$wasm"
    cargo run --locked -p third-party-licenses
)
python3 "$integration/prepare-web.py" "$source/frontend"
(
    cd "$source/frontend"
    UTILIBRE_VERIFIED_LICENSES=1 ./node_modules/.bin/vite build
    gzip -n -7 -k dist/assets/*.wasm
)
