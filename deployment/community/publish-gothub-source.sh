#!/bin/sh
# Release step only. Accept the tested p4 archive, never edit a source tree or patch.
set -eu
umask 077
target=/opt/utilibre/toolbox-public/gothub-utilibre.tar.gz
previous=22858dce411ebab0eee6eb0556f1e2947c5e54f9493925041d508d9bdc7b34cc
candidate=df2e428f002263ebd9cde56a39c77ca26996831dffd6efd4e8ecace05b7560f5

digest() {
    test -f "$1" && test ! -L "$1" || return 1
    sha256sum < "$1" | cut -d' ' -f1
}
if test "$#" -ne 1 || test "$(digest "$1")" != "$candidate"; then
    echo "Expected the reviewed GotHub p4 source archive as the only argument" >&2
    exit 2
fi
current=$(digest "$target")
if test "$current" = "$candidate"; then
    sha256sum "$target"
    exit 0
fi
test "$current" = "$previous" || { echo "Unexpected existing GotHub offer" >&2; exit 1; }

backup=$(mktemp -d /opt/utilibre/source-update-gothub-XXXXXX)
cp "$target" "$backup/gothub-utilibre.tar.gz"
test "$(digest "$backup/gothub-utilibre.tar.gz")" = "$previous"
# Replace atomically on the same filesystem. The private backup stays outside the web root.
stage=$(mktemp /opt/utilibre/toolbox-public/.gothub-XXXXXXXX)
trap 'rm -f -- "$stage"' EXIT
cp -- "$1" "$stage"
test "$(digest "$stage")" = "$candidate"
test "$(digest "$target")" = "$previous"
chmod 644 "$stage"
mv -T -- "$stage" "$target"
sha256sum "$target"
