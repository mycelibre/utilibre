# DeGoog search repair, 2026-11-09

The installed app remains DeGoog 1.0.0 at `4a9bcc74f0fceaa33efbab4777f063274cce23d6`. The local package version is `1.0.0+utilibre.search.20261109`, image tag `1.0.0-search-20261109-p2`. The unique version invalidates native asset URLs so existing browser/CDN caches cannot retain the old UI. It preserves the existing Bun 1.3.14, DOMPurify 3.4.17, patched native libraries, image configuration and security layers. `build.py NEW_PRIVATE_DIRECTORY [CANDIDATE_TAG]` reproduces a source overlay on immutable base `sha256:d39a6b372274f39f4ef42af4d865451106534516c728d4d8a5499d60a1e6b157`; it does not deploy. Its pinned esbuild inputs are checked against SHA-256 and original lockfile SHA-512. Compilation runs without network access and uses the base's patched DOMPurify.

The Brave module and required parsing helpers come from [SearXNG's exact upstream fix](https://github.com/searxng/searxng/commit/d47cb96bfb79240d487bdb2336886d0dc59f2f30). The module is unchanged. The helpers are extracted unchanged from that revision's `searx/utils.py`; source hashes are in `engine-source.json`. They parse plain objects and Svelte IIFE/mixed data without executing JavaScript. Existing Google CSE, Mwmbl, Open Library and Hacker News modules remain at `d48c4b555421e824342c51d68482dd0898e54d0f`.

The source offer includes the verified 2026-10-22 sanitizer build manifest and lock under `security-dependencies/` and at the archive root. Its lock SHA-256 is `6214b3a708b1da3731e88730c447273493089938349fedf0c5b7c51f29dd7aac`. The retained base image has no root lockfile and an outdated package declaration for DOMPurify; actual runtime and both client bundles use 3.4.17. This release corrects that package declaration without changing installed dependencies, and the source archive contains the exact resulting package.json plus the verified build lock.

`bridge-and-status.patch` preserves Python exception messages/types across the native RPC, correctly classifies CSE's HTTP-200 JSON error 429 as a provider rate limit, and explains failed providers in the ordinary renderer, streaming renderer and no-JavaScript results. Successful providers keep their own attribution. It applies after `degoog-security.patch` to pristine pinned app source, or directly to the retained runtime source. Google coverage has not been restored.

Fresh Web searches select Brave, Mwmbl and Google CSE. Existing engine booleans in browser IndexedDB are preserved; upstream engine discovery adds Brave. Books remain Open Library and IT remains Hacker News. No default-engines file or browser storage is overwritten. Provider disclosure is updated by `configure.py`; only two new server egress hosts are needed: `search.brave.com` and `imgs.search.brave.com`. No proxy, account, client tracking, direct browser provider request or new service is introduced.

## Validation and activation

Run `native.test.ts` using Bun and `parser-test.py` using Python inside the exact candidate, with the reviewed engine directory mounted at `/opt/searx-engines`. Use `--network none`, read-only root and an isolated `/tmp`. These exercise actual native RPC/classification, bilingual partial/empty copy, plain/IIFE/mixed parsing, apostrophes and malformed input.

`fixture-server.ts` is for a disposable candidate only. Mount a private synthetic Brave response at `/fixtures/brave-fixture.html`, a separate writable data directory, and the reviewed engines. Put that app on an internal Docker network without egress; connect the unchanged production gateway configuration with a loopback-only listener. Add the synthetic host mapping `imgs.search.brave.com:93.184.216.34` to the test container so the unchanged SSRF DNS validation can proceed; all actual HTTP transport returns local fixtures. Do not change production DNS or SSRF settings. `DEGOOG_CHECK_ORIGIN=http://127.0.0.1:PORT node check-browser.mjs` checks desktop/mobile, existing disabled preferences, provider labels, Spanish empty failures, no-JavaScript search, image assets, same-origin requests and JavaScript errors. The private provider HTML is not published in the source archive.

Compare candidate/base with the same frozen Trivy cache, all database updates disabled, offline scanning and network namespace isolation. Configuration and base layers must match. Record the scanner's limitations; this comparison is not a promise of zero vulnerabilities.

Before activation acquire `acquireReleaseLock('/var/lib/utilibre-maintenance/package-release.lock')` from `deployment/maintenance/security-20261103/release-lock.mjs`. Back up the two app settings files, mounted engine directory and Compose file privately. Run `configure.py STAGED_ENGINE_DIRECTORY`, change only DeGoog's image and the two explicit hosts in `compose.evaluation.yaml`, and use `docker compose ... up -d --no-deps degoog`. Preserve the previous image and backup. Publish with `publish-degoog-source.sh`; it keeps the previous source archive in its private staging directory and includes exact runtime assets, dependency manifests, bridge patches and engine provenance. Complete one bounded public synthetic browser query and retain its counts/statuses. No repeated provider retries or bypasses.

For rollback restore only the backed-up DeGoog settings/engines and its two Compose values under the same lock, recreate only DeGoog, and restore the retained source archive. Browser preferences are untouched in either direction.

### December dependency release

The source archive includes the runtime manifest and Bun lock. The package pins
cover DOMPurify 3.5.0, Hono 4.13.23 and ip-address 10.7.7. Starting from the
archive root, install the locked production dependencies with Bun 1.3.14
using `bun install --frozen-lockfile --production --ignore-scripts`. Install
esbuild separately using the version and integrity in
`utilibre-deployment/degoog-search-repair/build-toolchain.json`, then build
the two shipped browser entry points:

```sh
DEGOOG_ESBUILD_ENTRYPOINT=/absolute/path/to/esbuild/lib/main.js \
  bun utilibre-deployment/degoog-search-repair/build-dependency-bundles.mjs
```

The two outputs are `src/public/app.js` and `src/public/settings-page.js`.

### Rechecking a later release

Run the browser fixture on both the original and the proposed image. Set
`DEGOOG_BROWSER_REPORT` to a new private report directory for each run,
`DEGOOG_ASSET_VERSION` to the exact expected query value (for example
`1.0.0+utilibre.node.20261207`), and optionally `CHROMIUM` to an installed
browser executable. The default version still targets the November build.
The test checks the app and settings asset URLs, four settings responses,
desktop and mobile search, and search with JavaScript disabled. Browser
contexts block cross-origin requests and service workers. Run Chromium and
the provider fixture in an isolated network namespace with no external
route as well. In a shared loopback namespace change only the upstream
address in the temporary gateway copy from `degoog:4444` to
`127.0.0.1:4444`. The real gateway file stays unchanged. A passing result
says nothing about current provider availability.
