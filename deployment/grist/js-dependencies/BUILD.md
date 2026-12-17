# Grist 1.7.21 dependency release

Use the Grist source in this archive at upstream revision
`6dfae2fa33af6ef057b5de676afc85e6f3026fc6`. The top-level package and Yarn lock
are the browser build inputs. The worker manifest and its lock are under
`sandbox/pyodide/worker`. The reviewed server dependency manifest and lock are
under this integration directory.

For the December 17 candidate use this directory's package.json and yarn.lock
at the application root. The test suites import `decompress` by its existing
name. Yarn resolves that development dependency to the maintained
`@xhmikosr/decompress` fork. Keep the three upstream archive test suites.
The [existing adapter](../browser-security.patch) uses the asynchronous
`image-size/fromFile` interface shipped with 2.0.4. In a clean disposable
source copy apply only its ActiveDoc hunk before compiling. From the Grist
root, with REPO pointing at the Utilibre checkout, run

```sh
git apply --check --include=app/server/lib/ActiveDoc.ts "$REPO/deployment/grist/browser-security.patch"
git apply --include=app/server/lib/ActiveDoc.ts "$REPO/deployment/grist/browser-security.patch"
```

If the source already contains the adapter, verify it against the patched
clean copy. Preserve the existing runtime repair and confirm both the built
ActiveDoc and installed module match before release. In addition to the normal
build, run the upstream ActiveDoc, Archive and DocApiAttachments tests.

With Yarn 1.22.22 and Node 22.23.4 from the exact base image in `images.json`,
run `yarn install --frozen-lockfile --ignore-scripts --production=false`.
Disconnect networking, then run:

```sh
GRIST_SKIP_EXT_AUTOSETUP=1 GRIST_BUILD_CHANNEL=release \
GRIST_BUILD_COMMIT=6dfae2f-js20261207 yarn run build:prod
```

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
