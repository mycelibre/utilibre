# Reactive Resume slim runtime

The runtime uses the production Reactive Resume application image `sha256:c5a97af7b29420b36410a0d904a345fcf5cf9f9f008dad242103e3adb8d60656` and Google's signed distroless Node 24 Debian 13 base `sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6`. The application retains the original entrypoint, working directory, health check, migrations, frontend bundles, and non-root user.

`prepare.py` validates the vendor package inputs and produces the Docker context. `Dockerfile` builds the image without network access after the context has been prepared. `reassemble.py` can reuse the existing application layer blobs when disk space is tight. It retains the Debian 13 base and the application files covered by the same parity check. The package change replaces the `cross-spawn` payload and updates its pnpm lock, workspace override, installed lock, and dependency links.

The `source-pins` directory now tracks the next build alongside
`node-runtime-20261207/resume`. The December 17 Vite and semver pins require
a fresh build and a matching new source archive. For the previous image use
the pins inside its published source archive and the authenticated inputs
under `utilibre-runtime`. A cross-spawn-only overlay cannot upgrade Vite.

The application needs only Dash for its original entrypoint and `env` for its shipped Yarn and Corepack commands. The Debian package metadata records the actual upstream versions. The provenance records which package files are included.

`compare.py` checks the application files, image configuration and exact private vulnerability scans. `check-restored.mjs` uses disposable services and synthetic data for browser sign-in, storage, PDF, account export, JSON import, and restored-data rollback. With `RESUME_FIXTURE_OCI_BUNDLE`, the fixture runs the unpacked candidate with `runc` and uses the same bind destinations as Compose. The fixture font and PDF reader inputs are listed in the review evidence.
