#!/usr/bin/env bash
# Package the trial source and a proposed shared source index on disk only.
set -euo pipefail
umask 022
[[ $EUID == 0 && $# == 2 ]] || { echo 'Usage: stage-source.sh WORK HYPER_COMPRESS_SOURCE_TAR_GZ' >&2; exit 2; }
d=$(realpath -e "$1")
[[ $d =~ ^/var/tmp/codex/bento-[A-Za-z0-9-]+(/candidate)?$ ]]
archive=$(realpath -e "$2")
[[ $(sha256sum "$archive" | cut -d' ' -f1) == 562522f3acdb6ce85d3b355526a6ba433cdfc2ccc32ec5d16bc8d7a9d9d42be2 ]]
here=$(realpath "$(dirname "$0")")
root=$(realpath "$here/../../..")
export TMPDIR="$d/tmp"
(( $(df -Pk "$d" | awk 'END {print $4}') >= 2097152 ))
install -m 0644 "$archive" "$d/in/hyper-source.tar.gz"
timeout -k 5 150 unshare --net setpriv --reuid=65534 --regid=65534 --clear-groups --bounding-set=-all --no-new-privs \
    env -i HOME="$d/home" TMPDIR="$d/tmp" PATH="$d/node/bin:/usr/bin" LC_ALL=C TZ=UTC \
    node "$here/stage-source.mjs" "$d" "$root"
