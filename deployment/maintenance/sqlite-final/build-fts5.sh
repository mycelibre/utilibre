#!/bin/bash
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# Run as an unprivileged user with a fresh /work, read-only /inputs and no network.
set -euo pipefail
umask 022
test "$(id -u)" -ne 0
test "$(dpkg --print-architecture)" = amd64
export LC_ALL=C HOME=/work TMPDIR=/work SOURCE_DATE_EPOCH=1797897600
test ! -e /work/src
cd /inputs
sha256sum --strict -c - <<'SUMS'
4112cab5cabf3892c5ad01bf0768e7784ea204afe2249e564d30d994979443ef  sqlite3_3.54.1-2.dsc
ec8e9bb58db16bd661c6f44426855536831f3a004ac1aa8292d24db2ac504999  sqlite3_3.54.1-2.debian.tar.xz
faeff7682200b3dd58c8f0f229892a7271c73c1fdabc86e7315eb31eb7cb6e83  sqlite3_3.54.1.orig.tar.xz
67906ee141109bebe43cdcf197892806397dabc79f5cd7f05f1278f47b0c5e25  sqlite3_3.54.1.orig-www.tar.xz
0a0e696633ed80f934a94b218636d4f70d02eb590c64a2601f0621007e4aa126  2f98790dd224128726c92a5771334d50fbab5f3a.patch
104d79ae121b5c9736413ecf684a8fbcd7ac81f7969617983434aeb9f69cc1c0  2e21a28e8d6f579abceae3e995797a866e83356e.patch
SUMS
case "${1:-}" in
  bookworm)
    echo '172b1f317341d5425eb9415048086f6a403f6cb268c582bfa228f4272917188d  bookworm.rules' | sha256sum -c -
    options='-DSQLITE_MAX_FUNCTION_ARG=127 -DSQLITE_MAX_PAGE_COUNT=1073741823'
    rules=/inputs/bookworm.rules ;;
  trixie)
    echo '6dcffe1e100a489ed0dd995fc08ebbf207c4c6f61366b5c875bc4feb05b27082  trixie.rules' | sha256sum -c -
    options='-DSQLITE_MAX_FUNCTION_ARG=127 -DSQLITE_MAX_PAGE_COUNT=4294967294'
    rules=/inputs/trixie.rules ;;
  debian)
    options=''
    rules=/work/src/debian/rules ;;
  *) exit 2 ;;
esac
cd /work
dpkg-source -x /inputs/sqlite3_3.54.1-2.dsc src
cd src
# The older release assigns through pbBadkey here. Only adapt that one
# unchanged context line. Keep upstream additions and removals intact.
sed 's/^       bBadkey = 1;$/       *pbBadkey = 1;/' \
  /inputs/2f98790dd224128726c92a5771334d50fbab5f3a.patch > ../first.patch
for file in ../first.patch /inputs/2e21a28e8d6f579abceae3e995797a866e83356e.patch; do
  awk '/^diff --git / { emit = ($3 ~ /^a\/ext\/fts5\/[^/]+\.[ch]$/) } emit' "$file" |
    patch --batch --forward --fuzz=0 -p1
done
sha256sum ext/fts5/{fts5Int.h,fts5_buffer.c,fts5_config.c,fts5_expr.c,fts5_index.c} > ../repaired.sha256
sha256sum --strict -c - <<'REPAIRED'
6fa163273855ec322cec78c4664d0a7cdc4ba130508ca9adeb30d0cd61feb58d  ext/fts5/fts5Int.h
9179e2f6e9b2faf3466c072e9f83da0f68811a21e05fb0d503c4b617bf10eb75  ext/fts5/fts5_buffer.c
bfea69d3e838bb0784ba2b379c6a9c743fbfd0a6355fb2ecd4267a32db94a0d2  ext/fts5/fts5_config.c
daa359f6b9e37d65f747b05b6ee3d658268b996b81c2d1aed08c89867bba06f1  ext/fts5/fts5_expr.c
e4bc633ad6b07894487c33bcbf2695bf3b6faf77466f6cb59bb4109a25c6415f  ext/fts5/fts5_index.c
REPAIRED
mkdir ../bin ../out
ln -s /usr/bin/tclsh8.6 ../bin/tclsh
export PATH=/work/bin:$PATH DEB_BUILD_MAINT_OPTIONS='hardening=+all'
if [ "$1" != bookworm ]; then export DEB_BUILD_MAINT_OPTIONS='hardening=+all future=+lfs'; fi
eval "$(dpkg-buildflags --export=sh)"
flags=$(sed -n '/^export CFLAGS +=/,/^$/p' "$rules" | sed '1s/^export CFLAGS += //;s/\\$//' | xargs)
export CFLAGS="$CFLAGS $flags $options"
cd ../out
/work/src/configure --build=x86_64-linux-gnu --prefix=/usr --with-tcl=/usr/lib/x86_64-linux-gnu/tcl8.6 \
  --enable-threadsafe --soname=legacy --disable-rpath --dynlink-tools --enable-load-extension \
  --enable-json --enable-fts4 --enable-fts5 --disable-amalgamation --libdir=/usr/lib/x86_64-linux-gnu
make -j2 libsqlite3.so
if [ "$1" = bookworm ]; then
    make -j2 sqlite3
fi
LD_PRELOAD=$PWD/libsqlite3.so python3 -IB - <<'PYTHON' > ../compiled-options.txt
import sqlite3
assert sqlite3.sqlite_version == '3.54.1'
for row in sqlite3.connect(':memory:').execute('pragma compile_options'):
    print(row[0])
PYTHON
grep -qx ENABLE_FTS5 ../compiled-options.txt
