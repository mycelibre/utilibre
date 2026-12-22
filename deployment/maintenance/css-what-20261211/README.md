# css-what runtime update

RSSHub's css-select 7 accepts the published 8.1.0 release. The lock patch
updates that edge in the upstream lock pinned by the running RSSHub revision.

cheerio-select 2 and css-select 5 use the 6.2.2 package layout. The legacy
overlay compiles the published 8.1.0 parser and serializer into the existing
formats and retains the 6.2.2 entry points, metadata and selector token types.
RSSHub and BiblioReads ship the CommonJS copy. degoog and Wishlist ship both
CommonJS and ESM. The Docker layer verifies the original bytes and replaces
only the files already shipped.

Create the build contexts with `prepare.py` using the pinned TypeScript
6.0.3 compiler. For RSSHub, build the `rsshub-8` context on the exact retained
production image using `BASE`, then build the `legacy` context on that staged
image with `PACKAGE_DIR=/app/node_modules/.pnpm/css-what@6.2.2/node_modules/css-what`.
For BiblioReads, build `legacy` on its exact retained production image with
`RUNTIME_USER=1000:1000`. For degoog, also pass `JS_RUNTIME=bun` and
`MODULE_FORMATS="commonjs es"`. For Wishlist, build the same `legacy`
context with `Dockerfile.wishlist`. Verify ordinary selectors and the role's
native workflow on both exact images before changing a production pin.

## Repeat the legacy build without downloads

Use the three npm package archives named in `pins.json` in a private
directory. The replay verifies both digests before extracting each archive.
It compiles only the parser and serializer for the existing 6.2.2 layout.
The separate RSSHub 8.x context needs the upstream lock and is skipped in
this mode. Use an empty, disk-backed work directory and TypeScript 6.0.3.

```sh
recipe=deployment/maintenance/css-what-20261211
python3 -IB "$recipe/prepare.py" "$work/replay" \
  --offline-legacy "$archives" \
  --compiler "$PWD/portal/node_modules/typescript/lib/typescript.js"
python3 -OB "$recipe/test_prepare.py"
```

Compare every installed copy against the generated
`legacy/CANDIDATE-SHA256SUMS`, with both module formats wherever both ship.
Check all remaining JS entry points, types and package metadata against
the retained npm tarball. Check for extra copies or mounted overrides and
exercise ordinary selectors in the application's own isolated runtime.
A matching package label alone is insufficient. Recheck the exact running
image, the files used by each role and the release source before recording
a time-limited mitigation. The build never writes a review decision.
