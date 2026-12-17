# Maintenance candidates, 17 December 2026

This record covers isolated preparation. No service activation, queue closure or
change to release permissions follows from these checks.

## Application changes

- The portal uses Vite 8.3.7 and binds its preview to loopback. Bookplate and
  both Candlr lock sets passed clean installs and small Vite 8.3.7 builds.
  Rallly (7.3.8) and both Reactive Resume variants (8.3.7) have updated
  workspace pins. Check each frozen lock with its own pnpm version and build
  the whole application before release.
- The [Grist build inputs](../../deployment/grist/js-dependencies/BUILD.md)
  use the maintained archive reader under the existing import name. Its
  isolated checks covered ZIP, TAR, gzip-compressed TAR and asynchronous PNG
  dimensions. Full application and import tests remain required.
- The patch inventory now records the Penpot rendering change separately.
  The disposable patch test does not authorize an image rebuild or rollout.
  The Keyoxide notice test checks repeatable bytes, permissions, symlink
  preservation and refusal to overwrite an existing output.
- BentoPDF signature tests covered the pinned candidate in English and
  Spanish at two viewport sizes. Separate checks exercised merge,
  compression, Markdown and both OCR languages. Keyoxide tests used the
  pinned application and gateway with simulated providers. They included
  matching and mismatched keys, rate limits, skipped claims and source
  downloads. Keep both candidates subject to their existing release gates.
  Repeat the checks against any replacement image.

## Replaying the Alpine package simulation

[busybox-plan.sh](../../deployment/maintenance/alpine-final/busybox-plan.sh)
checks a proposed transaction for one immutable image. Use an isolated
Linux amd64 worker with Alpine apk and trusted distribution keys. The trial
used the Alpine 3.24.2 userspace from the BentoPDF candidate with amd64
manifest SHA-256
`3052177c55b572f5b935827187a2246a12c77ea506bed5682c9d638465a7606c`.

1. Verify the source manifest, config and layers. Reconstruct the four
   metadata files listed below from the merged filesystem of the image.
   Respect whiteouts and reject links. Record the queue artifact SHA-256 (OCI index or
   manifest) and
   the hashes of all four files in the private evidence.
2. In a separate download step fetch only the script's pinned APKs from
   `https://dl-cdn.alpinelinux.org/alpine/v<branch>/main/x86_64/`.
   Use the branch matching the image. Keep the APKs under the branch
   directory and mount the following layout read-only inside the worker.

   ```text
   /var/tmp/codex/packages/<branch>/<package>.apk
   /var/tmp/codex/packages/<branch>/<image>/etc/alpine-release
   /var/tmp/codex/packages/<branch>/<image>/etc/apk/arch
   /var/tmp/codex/packages/<branch>/<image>/etc/apk/world
   /var/tmp/codex/packages/<branch>/<image>/lib/apk/db/installed
   ```

3. Disable networking and omit service data, credentials and management
   sockets. Run as UID 65534 with a read-only root. Set `image` to the
   64 lowercase hexadecimal digits of that artifact digest, without a prefix.
   Run one plan at a time and retain the output and exit status outside
   the input tree.

   ```sh
   timeout 30 sh busybox-plan.sh "$branch" "$image"
   ```

The script verifies the hashes and vendor signatures. It accepts exactly
three upgrades, for busybox, busybox-binsh and ssl_client. Expected versions
are 1.37.0-r23 on 3.22, 1.37.0-r33 on 3.23 and 1.37.0-r34 on 3.24.
Two specific images have stale world checksums. Their plans additionally
supply signed copies of installed Expat or Nginx packages after verifying
both metadata hashes. Any extra package change fails the check.

All 68 plans repeated with identical output. A changed package was rejected.
The simulation does not run installation scripts or test application
compatibility. Before requesting approval, build a new immutable candidate
for each target, verify package contents, rerun its behavior checks, review
the exact artifact assessment and retain its rollback materials.
