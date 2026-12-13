#!/usr/bin/env bash
set -euo pipefail
umask 022

if (( $# < 2 || $# > 3 )); then
  printf 'Usage: %s <node-tar repository> <output directory> [package version]\n' "$0" >&2
  exit 2
fi

recipe=$(cd -- "$(dirname -- "$0")" && pwd)
upstream=$(cd -- "$1" && pwd)
output=$(cd -- "$2" && pwd)
scratch=$(mktemp -d "${TMPDIR:-/tmp}/npm-tar-backport.XXXXXXXX")
trap 'rm -r -- "$scratch"' EXIT

requested=${3:-$(node -p 'require(process.argv[1]).packages["node_modules/tar"].version' "$recipe/package-lock.json")}
case "$requested" in
  7.5.21+utilibre.20261207.1) provenance="$recipe/provenance.json" ;;
  7.5.21+utilibre.20261212.2) provenance="$recipe/provenance-20261212.json" ;;
  7.5.21+utilibre.20261212.4) provenance="$recipe/provenance-140231.json" ;;
  *) printf 'Unknown tar release %s\n' "$requested" >&2; exit 2 ;;
esac
base=$(node -p 'require(process.argv[1]).upstreamBaseCommit' "$provenance")
version=$(node -p 'require(process.argv[1]).version' "$provenance")
patch_sha=$(node -p 'require(process.argv[1]).sourcePatchSha256' "$provenance")
printf '%s  %s\n' "$patch_sha" "$recipe/tar7-security.patch" | sha256sum --status -c -

git -C "$upstream" archive "$base" .tshy LICENSE.md README.md package.json package-lock.json scripts/build.sh src tsconfig.json |
  tar -xf - -C "$scratch"
cd "$scratch"
git apply "$recipe/tar7-security.patch"
if [[ "$requested" != 7.5.21+utilibre.20261207.1 ]]; then
  delta=$(node -p 'require(process.argv[1]).incrementalSourcePatch' "$provenance")
  digest=$(node -p 'require(process.argv[1]).incrementalSourcePatchSha256' "$provenance")
  printf '%s  %s\n' "$digest" "$recipe/$delta" | sha256sum --status -c -
  git apply "$recipe/$delta"
fi
if [[ "$requested" == 7.5.21+utilibre.20261212.4 ]]; then
  printf '%s  %s\n' 4cdd6a10d678fee80a296a28b95825d493fc68aed0d3836aecc0976587d00667 "$recipe/tar7-stream-input.patch" | sha256sum --status -c -
  git apply "$recipe/tar7-stream-input.patch"
fi
npm ci --ignore-scripts --no-audit --no-fund
npm run prepare

node - "$provenance" <<'JS'
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const provenanceFile = process.argv[2];
const provenance = require(provenanceFile);
for (const [moduleType, expected] of [['commonjs', provenance.compiledCommonJsSha256], ['esm', provenance.compiledEsmSha256]]) {
  const actual = createHash('sha256').update(fs.readFileSync(`dist/${moduleType}/index.min.js`)).digest('hex');
  assert.equal(actual, expected);
}
const manifest = require('./package.json');
manifest.version = provenance.version;
manifest.files.push('UTILIBRE-BACKPORT.json');
if (provenance.thirdPartyNoticesSHA256) {
  const name = 'THIRD-PARTY-NOTICES.txt';
  const notice = fs.readFileSync(require('node:path').join(require('node:path').dirname(provenanceFile), provenance.version.endsWith('20261212.4') ? 'notices-140231' : '.', name));
  assert.equal(createHash('sha256').update(notice).digest('hex'), provenance.thirdPartyNoticesSHA256);
  fs.writeFileSync(name, notice);
  manifest.files.push(name);
}
fs.writeFileSync('package.json', JSON.stringify(manifest, null, 2) + '\n');
fs.copyFileSync(provenanceFile, 'UTILIBRE-BACKPORT.json');
JS

npm pack --ignore-scripts --offline --pack-destination "$scratch"
archive="tar-$version.tgz"
cmp "$scratch/$archive" "$recipe/vendor/$archive"
cp "$scratch/$archive" "$output/"
