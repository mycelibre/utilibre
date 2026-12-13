#!/bin/sh
# Prepare the source tree used by the FerretDB Linux amd64 rebuild.
set -eu
archive=$(realpath "${1:?supply the November 9 FerretDB source archive}")
out=${2:?supply a new source directory}
recipe=$(cd "$(dirname "$0")" && pwd)
printf '%s  %s\n' 6130a5ad3d5d5e8e5161af3e2f248592f10abd72126b4b49b83c6d12bc8eaa32 "$archive" | sha256sum -c
mkdir "$out"
cd "$out"
tar -xzf "$archive"
for file in go.mod go.sum UTILIBRE-SOURCES.json; do
    cp "$recipe/ferretdb-locks/$file" "$file"
done
cp "$recipe/build-ferretdb.sh" UTILIBRE-REBUILD.sh
chmod 700 UTILIBRE-REBUILD.sh
sha256sum -c "$recipe/ferretdb-locks/input.sha256"
