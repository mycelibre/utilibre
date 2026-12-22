#!/bin/bash
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# No network, live mounts, service actions or review decisions.
set -euo pipefail
umask 077
recipe=$(dirname "$(realpath "$0")")
root=$(realpath -e "$1")
case "$root" in /var/tmp/codex/*/*) ;; *) exit 2 ;; esac
profile=$2
case "$profile" in
  bookworm) image=sha256:6a07f38a6ecf26ef67524730274c6ee2d641402c653ceff51dc13d0d976616e8 ;;
  trixie|debian) image=sha256:eb92e8373595e96f4dff736d82aa484704579dde4403a4445624f27094e70818 ;;
  *) exit 2 ;;
esac
test "$(id -u)" = 0
test -s "$root/$profile/compiled-options.txt"
test -f "$root/pins/$profile.deb"
work="$root/trial-$profile"
mkdir "$work"
chown 65534:65534 "$work"
opts=(--pull=never --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges
      --user 65534:65534 --pids-limit 64 --memory 512m --cpus=1 --log-driver none
      -e TMPDIR=/work -e HOME=/work -e UTILIBRE_SECURITY_DISPOSABLE=yes
      -v "$work:/work" -v "$recipe:/recipe:ro" -w /work)
package() {
    docker run "${opts[@]}" -v "$root/pins:/pins:ro" -v "$root/$profile/out:/build:ro" \
      --entrypoint python3 "$image" -IB /recipe/package-fts5.py "$1" > "$root/receipt-$1.json"
}
package "$profile"
if [ "$profile" = bookworm ]; then
    package cli
fi
# Extract exactly what the candidate archive ships, independent of the packaging tree.
docker run "${opts[@]}" -v "$root/pins:/pins:ro" --entrypoint bash "$image" -ec '
    set -eu
    dpkg-deb -x "/pins/$1.deb" old
    dpkg-deb -x libsqlite3-0_*.deb new
    if [ "$1" = bookworm ]; then
        dpkg-deb -x /pins/cli.deb old
        dpkg-deb -x sqlite3_*.deb new
    fi
    for phase in old new; do
        if [ -e "$phase/usr/bin/sqlite3" ]; then
            LD_LIBRARY_PATH="$PWD/$phase/usr/lib/x86_64-linux-gnu" "$phase/usr/bin/sqlite3" :memory: "pragma compile_options;" |
              grep -v "^COMPILER=" > "$phase.options"
        fi
    done
    if [ "$1" = bookworm ]; then cmp old.options new.options; fi
' bash "$profile"
step=0
for phase in old new old new; do
    lib="/work/$phase/usr/lib/x86_64-linux-gnu/libsqlite3.so.0"
    field=elf
    if [ "$phase" = old ]; then field=originalELF; fi
    digest=$(python3 -IB -c 'import json,sys; print(json.load(sys.stdin)[sys.argv[1]])' "$field" < "$root/receipt-$profile.json")
    docker run "${opts[@]}" -e LD_PRELOAD="$lib" --entrypoint python3 "$image" \
      -IB /recipe/check-fts5.py "$step" "$digest" > "$root/result-$profile-$step.json"
    step=$((step+1))
done
printf 'Passed %s library, backup, rollback and reopen checks\n' "$profile"
