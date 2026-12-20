# Maintenance candidates, 17 December 2026

This record covers isolated preparation. No service activation, queue closure or
change to release permissions follows from these checks.

## Application changes

- The portal uses Vite 8.3.7 and binds its preview to loopback. Bookplate's
  production build and all 82 tests passed. Both Candlr frontend versions
  built and passed 14 tests each. The [Candlr image replay](#candlr-image-replay)
  covers the runtime separately.
- [Rallly](space-and-updates-2026-12-17.md#rallly-web-workspace) built with
  Vite 7.3.8. The web type check, 753 unit tests and two adapter checks passed.
- Reactive Resume's two sets of workspace pins match. One clean pnpm 12.9.1
  install built the web and server with Vite 8.3.7. On a single worker, 219
  web and 119 server tests passed. Four OAuth integration tests were skipped.
  Earlier runs failed a toast timing assertion, a timeout and the concurrent
  health response threshold. The original implementation passed three isolated
  repeats and the final full run, with only 19 ms of margin on the latter.
  Keep the original code and thresholds. Repeat under representative load
  before release. Both packaging variants still need final image checks.
- The [Grist build inputs](../../deployment/grist/js-dependencies/BUILD.md)
  use the maintained archive reader under the existing import name. Its
  release and test projects compiled. The upstream server suites passed 87
  tests including imports, archives and attachments. All 21 CSV tests and
  three compiled archive/image checks passed. Five Python isolation tests
  remain pending in a worker with the intended sandbox.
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

## Candlr image replay

The published Candlr archive (SHA-256
`39998c3adf553df7f0a03df5e1b711efbe3d81de35fd1bf46685678968cdada0`)
includes a different frontend. Its 2.4.0-p1 lock would change 148 entries.
The maintained frontend at `c8ac0eb11703e92c6daa3ad7908f2f219265e1a3`
reproduced the base's client assets and installed modules with the prior
manifests. Use that input. Review the source offer and confirm feature parity
with the backend before any release. Retain the existing backend and its data.

1. Use a fresh, unprivileged Linux amd64 worker without a management socket,
   server data or credentials. Verify the parent index
   `sha256:4c1a7a56a13c4814a9052e022ca55b1f949844ce6645aef41121b939ec9c4289`
   and its blobs. In a disposable OCI layout, tag the amd64 manifest
   `sha256:64014ef97f636cb7168445b452a2478f4b7e37d90bf61a27e96e79c03d4427e2`
   as `base`. Unpack with `umoci raw unpack --rootless --image layout:base parent`.
2. Set `recipe` to the absolute [Candlr directory](../../deployment/candlr/).
   Run `node "$recipe/prepare.mjs" "$PWD/source"` on the fresh pinned checkout.
   Copy only its frontend to an empty worker-local `/src`. The build embeds its
   path. Use Node 22.23.4, npm 10.9.9 and an integrity-verified package cache.
   Disable telemetry and network access. Run
   `npm ci --offline --engine-strict --ignore-scripts --no-audit --no-fund`,
   `npm test` and `npm run build` there. For a double build, supply the same
   fresh, private 32-byte base64 Astro key to both builds. Keep it out of
   source and logs. A new key changes the bundle and the image digest.
3. Copy `/src/dist` and `/src/node_modules` to `source/frontend/`. In Bash with
   GNU tar and umoci 0.6.0, run the following in the isolated workspace.

```bash
set -euo pipefail
node "$recipe/stage-vite.mjs" parent/app/frontend source/frontend layer
(
  cd layer
  find app/frontend/{package*.json,dist,node_modules/{vite,semver,.package-lock.json}} -print0 |
    LC_ALL=C sort -z |
    tar --null --no-recursion --format=gnu --owner=1000 --group=1000 \
      --mode='u+rwX,go+rX,go-w' --mtime=2026-12-17T00:00:00Z -cf ../frontend.tar -T -
)
umoci raw add-layer --image layout:base --tag trial --compress gzip \
  --history.created 2026-12-17T00:00:00Z \
  --history.created_by "Utilibre Candlr Vite and semver frontend" frontend.tar
python3 "$recipe/retain-healthcheck.py" layout trial checked
umoci raw unpack --rootless --image layout:checked verified
```

Only `checked` is a candidate. The intermediate tool drops the Docker
health check. Require the original runtime configuration, all 97 parent
layers in order, and exactly one new layer. Check the resulting dist and
installed packages against the build. Vite moves to 8.3.7 and semver to
7.8.6. Compare other modules against the parent. Verify both OCI archives
and test the final unpacked frontend with a loopback-only API address.

The two builds produced manifest
`sha256:871ec18281c1ace189b9dc5946e3db4f5b4d0c9be7c3edddb4ca67147f131659`.
The archived candidate retained the parent configuration. The login page,
stylesheet, forgot-password page and anonymous root redirect worked. No
account operation, provider call, email or migration was attempted. Require
the normal full backend and browser checks, a matched source offer and a
current assessment of this manifest before approval.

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

### December 20 follow-up

The two-argument BusyBox plan still checks the December 17 inputs. For the
December 20 package set, supply a third argument of `20261220`. The branch
pins in the same script cover Alpine 3.22 r24, 3.23 r34 and 3.24 r35.
Use an image's actual branch. Verify the four input files and image digest
again if the parent changes. Keep both exceptional world-file checks intact.

For a reviewed plan that requires exactly the three BusyBox APKs, stage a
directory with those three signed packages and a file named SHA256SUMS.
Copy the three lines from the matching dated branch of busybox-plan.sh in
their original order, including the ./ prefixes. Never generate this file
from downloads. Use an existing local tag that resolves to the recorded
parent image digest. Record its configured user and exact prior package
version. Build one candidate at a time without pulling images.

```sh
docker build --network=none --pull=false \
  -f deployment/maintenance/alpine-final/Dockerfile.busybox \
  --build-arg PARENT="$parent" --build-arg RUNTIME_USER="$runtime_user" \
  --build-arg BRANCH="$branch" --build-arg PRIOR="$prior" \
  --build-arg VERSION="$version" --iidfile "$receipt/candidate.id" \
  -t "$candidate" "$packages"
```

The two exceptional world files require separate review before building.
Reject changes outside the three package versions or a mismatch in runtime
configuration, user or parent layers. Recheck the immutable output in a
read-only container with all capabilities dropped. Save and assess that image
with the repository's offline scanner. Its image mode now allows a 256 MiB
individual temporary file for large executables while retaining the 8 MiB
output limits. Set TMPDIR to private disk-backed scratch before scanning.
An image shared by several containers requires a release plan for each
project, with exact pins, service checks and rollback. Package tests alone
do not authorize activation.
