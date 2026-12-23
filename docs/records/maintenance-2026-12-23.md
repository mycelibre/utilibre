<!-- SPDX-FileCopyrightText: 2026 Mycelibre contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# Dependency maintenance on 23 December 2026

## Running services

The scheduled ntfy update and the [nine semver releases](../../deployment/maintenance/runtime-20261222/README.md#third-rollout-on-23-december)
have separate release records. The semver work changed 19 installed copies
across 15 package and target findings. Verification used local service
responses and isolated recovery trials. These results cover the selected
images and tests only.

## Inputs for the next builds

The following changes are build inputs. Existing source archives remain
the reference for previously released images.

- Markmap, Candlr, Grist, Rallly and Reactive Resume pin domutils 4.1.2.
  The two Candlr frontends use css-select 7. Other consumers still need
  the css-select 5 interface. Upgrading css-select alone broke cheerio-select
  when it called the removed `_compileToken` function.
- [The shared adapter](../../deployment/toolbox/markmap/domutils-compat.mjs)
  restores six domhandler exports and the first matching child helper.
  It checks the hashes of both upstream entry points and leaves the new
  feed and subset implementations in place. Markmap runs it during
  preparation. For a standalone pnpm build, mount that file read-only and
  set `DOMUTILS_ADAPTER` to its absolute path in the builder. Both the
  workspace and pruned Resume install need the adapter. Follow the
  [Grist instructions](../../deployment/grist/js-dependencies/BUILD.md)
  for Yarn. Keep the adapter with the source for each resulting image.
- Use [Candlr's full frontend build](../../deployment/candlr/Dockerfile)
  after running `prepare.mjs` on a clean source checkout. The previous
  [Vite overlay](../../deployment/candlr/stage-vite.mjs) accepts only
  its original inputs. That overlay replaces too few directories to carry
  the selector changes. For historical replay use the recipe at
  `b42c46575d71406e8891d16085f5a962f2854b2c`.
- Actual and Grist use Axios 1.21.1 in the refreshed inputs. Rallly uses
  that version on the 1.x line. Rallly and Reactive Resume use es-toolkit
  1.53.1. Bookplate, Rallly and Reactive Resume pin Better Auth 1.7.31.
  Rebuild the clients and servers together. Exercise login, callback,
  sessions, logout and recovery with synthetic accounts before release.

## Checks

Run `node --test deployment/maintenance/security-review.test.mjs` to check
the selected hashes and consistent dependency versions. The Markmap build
and a Candlr frontend build ran in disposable directories. The Candlr trial
used Node 24 and passed 14 upstream tests. Repeat it with the pinned Node 22
builder for release. The Grist check covered the changed parser and HTTP
client dependency graph. The Rallly and Resume workspace checks covered
frozen lock resolution. Full application builds and sign-in trials remain
separate release steps.

The offline scan counted 30 fewer high and 39 fewer medium findings on
tracked build inputs. Counts refer to package and target combinations.
A changed lock does not replace code in running services or previously
compiled bundles.
