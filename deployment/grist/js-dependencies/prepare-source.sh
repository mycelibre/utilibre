#!/bin/bash
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# Build the reviewed source tree in a fresh offline worker. No install or activation.
set -euo pipefail
umask 077
export LC_ALL=C GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
unset TAR_OPTIONS
[[ $# == 3 && $EUID != 0 && ! -S /var/run/docker.sock ]] ||
    { echo 'Expected unprivileged worker and arguments SOURCE.tar.gz VENDOR_DIR NEW_DIR' >&2; exit 2; }
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
check() {
    [[ -f "$1" && ! -L "$1" && $(sha256sum < "$1" | cut -d' ' -f1) == "$2" ]] ||
        { echo "Unexpected input $1" >&2; exit 1; }
}
check "$1" 99d6d429ede3c5e44fe743bd950d82bd1414beda9319ab86c29f6538b7c8fb93
check "$here/../browser-security.patch" a6086da2e016e75f86764de10c4d5e59e98870eff2ab49a534dc2c1682594f7b
check "$here/build-compatibility.patch" 6a71b44552dc8f4934b90c210d98a352eb7656577c13b36b7df91a2f9ec5383e
check "$here/package.json" 63e31e36b1a86c66462b8e4948fcfc67024474bd68ff40fdbf4bb7bb730a88ac
check "$here/yarn.lock" 5e21a32e3e44239362000091f0f7d4f92afe7e57f1fbcb6ce8f78fc963e93c43
pins=(
    b68ba7ea7371197024cd18f1255308729793bd09cb66829c53666a280f5f6dab:glob-cli-14.0.9.tgz
    c47e4e28c0f692df451cc64f15ab4f04d60c0c9c5ac867e7d7d1a2278ff769da:glob-legacy-7.2.3-utilibre.1.tgz
    534b1c638e754cd69a736f273d93b4e6f4e7e692974fd3936894d308cd4b7256:exceljs-4.2.1+utilibre.20261212.1.tgz
    2f525901bd4f218dab81247518e1c4d1e2721a09d10018f000917e9ed3afb0a0:i18next-21.9.1+utilibre.20261212.1.tgz
    898efde3855708bc340e0698fc8522d2484a1cdb5f4104d9a31692fab5d915b1:minio-8.0.7+utilibre.20261212.1.tgz
)
for pin in "${pins[@]}"; do check "$2/${pin#*:}" "${pin%:*}"; done
mkdir -m 700 -- "$3"
tar -xzf "$1" -C "$3" --strip-components=1 --no-same-owner
mkdir -m 700 -- "$3/vendor"
for pin in "${pins[@]}"; do
    install -m 644 -- "$2/${pin#*:}" "$3/vendor/"
    check "$3/vendor/${pin#*:}" "${pin%:*}"
done
install -m 644 -- "$here/package.json" "$here/yarn.lock" "$3/"
cd -- "$3"
git apply --check --include=app/server/lib/ActiveDoc.ts "$here/../browser-security.patch"
git apply --include=app/server/lib/ActiveDoc.ts "$here/../browser-security.patch"
check app/server/lib/ActiveDoc.ts 9d605d6ca9eeb87a42aa7b15c224df15f4e655a2e1e0a7fc11bfe0fb113646ec
check app/server/lib/Archive.ts f5aef3416a0b1a886b5ee709d5f44970c5c6dca110aaff74d27b04ae7961f6f5
check buildtools/tsconfig-base.json 79d55184f32318b5b8bca0acc2a7f556d93dfdf6247a4bdbc9c4617f6f29c016
check test/server/lib/docapi/helpers.ts dc03921e9cce63a6231bfc6b6bfb3b2bd7d158b103298d7bfca3fdd4789743f2
git apply --whitespace=error --check "$here/build-compatibility.patch"
git apply --whitespace=error "$here/build-compatibility.patch"
check app/server/lib/Archive.ts a9874f4778a45f4345e6abd3eb97206e418e986d06faec5e67da13dbb45a9dfd
check buildtools/tsconfig-base.json 5059847d5f6d1256392207e48ac07cdfc79e0323f99dbd25fee94d3807012a4f
check test/server/lib/docapi/helpers.ts 45de54becdced95adbe3c8359dd32254e4e46f4bd6a6fb653c393d73de22d6c5
sha256sum package.json yarn.lock app/server/lib/{ActiveDoc,Archive}.ts buildtools/tsconfig-base.json test/server/lib/docapi/helpers.ts vendor/*.tgz
