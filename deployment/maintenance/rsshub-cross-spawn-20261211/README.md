# RSSHub cross-spawn update

The overlay upgrades the installed cross-spawn provider to the signed npm
release 7.1.1. The source lock updates the cross-env, ESLint and execa edges
within their declared 7.x ranges. Only cross-env's dependency is shipped in
the current traced runtime. Both css-what providers and their lock changes
are inherited from the verified CSS image.

Run `prepare.py` with the CSS-patched `pnpm-lock.yaml` and a new private output
directory. Build the resulting `context` on the exact image recorded in
`pins.json` with `LOCK_SHA256` set to `baselineLockSHA256`. Use the existing
RSSHub feed checks and `check-worker.cjs` to verify ordinary subprocess
and worker behavior on the two exact images.

The three vendor advisories cover Windows execution paths. The deployed
RSSHub image and Node process run on Linux. Upgrade the packaged provider
and use a finished production scan of the new image to verify retirement
of the predecessor findings.
