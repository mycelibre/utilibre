# Grist 1.7.21 dependency release

Use the Grist source in this archive at upstream revision
`6dfae2fa33af6ef057b5de676afc85e6f3026fc6`. The top-level package and Yarn lock
are the browser build inputs. The worker manifest and its lock are under
`sandbox/pyodide/worker`. The reviewed server dependency manifest and lock are
under this integration directory.

The December 23 rebuild inputs update Axios and domutils. Use this directory's
package.json and yarn.lock at the application root. The prior build receipts
and generated file hashes describe the December 17 candidate. Retain them
for rollback. Generate and review fresh receipts for a new build. The test suites import `decompress` by its existing
name. Yarn resolves that development dependency to the maintained
`@xhmikosr/decompress` fork. Keep the three upstream archive test suites.
The [existing adapter](../browser-security.patch) uses the asynchronous
`image-size/fromFile` interface shipped with 2.0.4. Use the [preparation script](prepare-source.sh) in a fresh
unprivileged offline worker with Git, Bash and GNU tar. Supply the reviewed
December 7 grist-source.tar.gz archive and a directory containing the five
December 12 vendor packages. These are the two glob packages, minio and
i18next from the cumulative release plus exceljs from the UUID release.
The script checks their SHA-256 pins, applies the ActiveDoc portion of the
patch and then applies the [build fixes](build-compatibility.patch). The
second patch maps the published image reader declarations for TypeScript,
adapts the tar-stream reader to a Node stream, and narrows the Axios fixture
defaults to the fields they supply. Preparation checks all inputs and outputs
and refuses an existing directory.

```sh
"$REPO/deployment/grist/js-dependencies/prepare-source.sh" grist-source.tar.gz vendor prepared
```

Use the retained source archive matching the reviewed digest if a freshly
generated upstream archive differs. Check it and all five vendor files with
the preparation script. Repacking or substituting a new digest requires
independent provenance review. The 25 December replay used the original
bytes and the existing pin.

Preserve the existing runtime repair and confirm both the built
ActiveDoc and installed module match before release. In addition to the normal
build, run the upstream ActiveDoc, Archive and DocApiAttachments tests.

With Yarn 1.22.22 and Node 22.23.4 from the exact base image in `inputs.json`,
run `yarn install --frozen-lockfile --ignore-scripts --production=false`.
Disconnect networking before running the build. CSS selectors 4 and 5
and htmlparser2 6 still expect the legacy adapter exports. Apply the
[shared adapter](../../toolbox/markmap/domutils-compat.mjs) to the hoisted
package before compilation. Include this file with the next source offer.

```sh
node "$REPO/deployment/toolbox/markmap/domutils-compat.mjs" node_modules/domutils
```

```sh
GRIST_SKIP_EXT_AUTOSETUP=1 GRIST_BUILD_CHANNEL=release \
GRIST_BUILD_COMMIT=6dfae2f-js20261223 yarn run build:prod
node_modules/.bin/tsc --build test
NODE_PATH="$PWD/_build" node --test "$REPO/deployment/grist/js-dependencies/check-build.cjs"
PATH="$PWD/node_modules/.bin:$PATH" GRIST_SKIP_EXT_AUTOSETUP=1 \
  ./test/test_env.sh mocha --exit --forbid-only --slow 8000 \
  _build/test/server/lib/{Archive,ActiveDoc,ActiveDocImport,docapi/DocApiAttachments}.js
(cd sandbox/grist && python3 -m unittest imports.import_csv_test)
```

The application tests need the matching native SQLite binding, SQLite CLI
and Grist Python environment. Keep real data, credentials and provider access
out of the worker. Record skipped sandbox tests separately and repeat them
with the intended runtime isolation before promotion.

## December 7 packaging reference

The following instructions and `generated.sha256` describe the earlier build.
The December 17 candidate also requires the new compiled server files,
corresponding runtime modules and reviewed output hashes. Do not release
it with only the older browser overlay.

Stage `static` and `_build/app/common/version.*` under `generated/` in the
image build context. The new build tag refreshes browser asset URLs. Verify
the output against `generated.sha256`. Copy the top-level `package.json` and
`yarn.lock` into `application/`. Copy the worker manifest and lock into
`worker/` and the supplied reviewed dependency manifests into `leaves/`.

Extract each authenticated npm archive in `inputs/` into
`modules/<package>-<version>/` using tar with one leading directory removed.
Use `plan.json` to check the expected prior and new package locations. Build
`Dockerfile` with networking disabled and `BASE` set to the exact base tag or
image ID recorded in `images.json`. The image consumes the already deployed
Grist sandbox, Python tooling, and native modules from that base. Earlier
source supplements document the inherited repairs.
