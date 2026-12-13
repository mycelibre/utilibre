# Utilibre Vector

Utilibre Vector is an independently hosted browser edition of Graphite at
revision `7477cd2fab315494e4c2613bc446c707733e6e7b`. The app uses the MIT
grant for Graphite's source. It ships the Utilibre mark, MIT-licensed Tabler
icons, and generated labels for specialized nodes. It loads the bundled
Lato font instead of using an external font service.

Build tooling needs Node 24, Rust 1.99 with the `wasm32-unknown-unknown`
target, wasm-bindgen 0.2.121, Binaryen 130, cargo-about 0.9.2, Python 3,
gzip and OpenSSL.
Run `sh build.sh <pinned Graphite checkout> <Lato font directory> <Utilibre SVG directory> <new work directory>`.
The font directory needs `Lato-Regular.ttf` and `OFL.txt`. The Utilibre SVG
directory needs `utilibre-icon-coral.svg` from the Utilibre brand assets.

The build uses Graphite's web feature and SVG rendering. The source patch
updates the archive, bytes and random-number dependencies, adapts the ZIP
reader, and loads a bundled font catalog before text editing starts. The
browser stores project data locally and users can keep an editable `.graphite`
download.
The static origin serves `frontend/dist` through the existing port 3234
Caddy route. The source offer carries the patch, locked dependencies, build
scripts and asset provenance.
