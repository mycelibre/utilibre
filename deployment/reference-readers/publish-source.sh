#!/bin/sh
# Package corresponding source after an exact prepare.sh run; no live service change.
set -eu
task_root=$(CDPATH='' cd -- "$(dirname -- "$0")/../.." && pwd)
task_service=${1:?Expected wikimore, freetar or structables}
task_candidate=${2:?Expected prepared candidate directory}
task_target=${3:?Expected absolute source-archive path}
case "$task_service" in wikimore|freetar|structables) ;; *) echo 'Unsupported service' >&2; exit 1;; esac
case "$task_candidate:$task_target" in /*:/*) ;; *) echo 'Use absolute paths' >&2; exit 1;; esac
[ -d "$task_candidate/source/.git" ] || { echo 'Prepared source missing' >&2; exit 1; }
(cd "$task_root/deployment/$task_service" && sha256sum -c inputs.sha256 >/dev/null)
if [ "$task_service" = structables ]; then
    # Both patches touch helpers.py. Reverse them in sequence on a private
    # index and check the whole tree, leaving the prepared checkout intact.
    (
        cd "$task_candidate/source"
        [ "$(git rev-parse HEAD)" = 2f6b7965b2427d4d57d65388bd5fd7f0a4358661 ]
        [ -z "$(git ls-files --others)" ]
        index_dir=$(mktemp -d "$task_candidate/.structables-index.XXXXXXXX")
        trap 'rm -f "$index_dir/index" "$index_dir/index.lock"; rmdir "$index_dir"' EXIT
        export GIT_INDEX_FILE="$index_dir/index"
        git read-tree HEAD
        git -c core.hooksPath=/dev/null add -u
        [ "$(git write-tree)" = 2f723cafd41edb33262d46de69fa031538b3280f ]
        for patch in lazy-start.patch upstream.patch; do
            git apply --cached --reverse --whitespace=nowarn "$task_root/deployment/structables/$patch"
        done
        [ "$(git write-tree)" = "$(git rev-parse 'HEAD^{tree}')" ]
    )
else
    git -C "$task_candidate/source" apply --reverse --check "$task_root/deployment/$task_service/upstream.patch"
fi
case "$task_service" in
    wikimore)
        [ -f "$task_candidate/leaflet/LICENSE" ] || { echo 'Leaflet license missing' >&2; exit 1; }
        set -- -C "$task_candidate" source leaflet -C "$task_root" "deployment/$task_service" deployment/reference-readers
        ;;
    *) set -- -C "$task_candidate" source -C "$task_root" "deployment/$task_service" deployment/reference-readers ;;
esac
task_temp="$task_target.tmp.$$"
trap 'rm -f "$task_temp"' EXIT HUP INT TERM
tar --sort=name --mtime='UTC 2026-11-24' --owner=0 --group=0 --numeric-owner \
    --exclude=.git --exclude='*.egg-info' --exclude=__pycache__ --exclude='*.pyc' \
    -czf "$task_temp" "$@"
tar -tzf "$task_temp" >/dev/null
mv -f "$task_temp" "$task_target"
trap - EXIT HUP INT TERM
sha256sum "$task_target"
