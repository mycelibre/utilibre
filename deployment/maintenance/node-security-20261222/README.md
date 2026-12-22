# Docutils and Node.js library updates

These are maintenance layers for the installed applications on 22 December
2026. Each Node.js layer replaces specific package directories on the
existing runtime. The parent image, its configuration and unaffected files
must match before using the layer. The accompanying source archive includes
the replacement source trees, license notices, Dockerfiles and registry pins.

| Application | Replacement packages |
| --- | --- |
| Internal Uptime Kuma | mysql2 3.25.0 and parse5 8.1.1 |
| Rallly | mysql2 3.25.0 |
| Spliit | mysql2 3.25.0 |
| Wishlist | mysql2 3.25.0, parse5 8.1.1 and http-cache-semantics 4.3.0 |

The separate `node-parse5-20261222-source.tar.gz` contains the parse5 8.1.1
and entities 9.0.0 layers for BiblioReads, DeGoog, Gathio, Grist, RSSHub and
Reactive Resume. Its README covers rebuilding from the corresponding parent.
See the [maintenance record](../../../docs/records/maintenance-2026-12-22.md#docutils-and-nodejs-library-updates)
for checksums of both archives and the Beaver source offer.

For Beaver Habit Tracker, see the separate `beaverhabits-utilibre.tar.gz`
offer. Its `docutils-20261222` directory contains the maintenance recipe.
The upstream licenses apply to their respective files.

## Rebuild one Node.js layer

Download `node-libraries-20261222-source.tar.gz` from the Utilibre source
index and check its SHA-256 against the [maintenance record](../../../docs/records/maintenance-2026-12-22.md#docutils-and-nodejs-library-updates).
Extract into an empty working directory. The archive has a directory per
application and an `images.json` manifest. The example uses Spliit. Change
the directory name to `kuma`, `rallly` or `wishlist` to test another layer.

```sh
set -eu
app=spliit
sha256sum --check SHA256SUMS
parent=$(node -p "require('./images.json')['$app'].baseTag")
expected=$(node -p "require('./images.json')['$app'].base")
test "$(docker image inspect --format '{{.Id}}' "$parent")" = "$expected"
docker build --network=none --pull=false -t "local-review:$app" "$app"
```

The parent tag is an operator-local reference. The archive supplements the
application sources and requires the recorded base image. Check an existing
parent before rebuilding. A rebuild produces a new candidate that needs its
own assessment. The archive contains no subscriber records or database dumps.

## Verify the update

Check the installed package manifests at the exact paths in `images.json`.
Some pnpm store directory names still refer to the parent version. Compare
file trees and confirm changes stay within the listed directories. Check
the active module paths through the application's own resolver.

Run database queries using named parameters and a rollback on a disposable
database. Check HTML parsing through the consuming module, including non-ASCII
text. Test cache freshness and Vary handling in Wishlist. Exercise the
application with fictional data, check recovery and compare vulnerability
reports for both images with the same scanner and database. Repeat the
runtime and health checks after deployment. See the maintenance record for
the results and scope of this run.
