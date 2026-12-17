#!/bin/sh
# Run as an unprivileged user in a disconnected Debian amd64 build environment.
set -eu
umask 022
test "$(id -u)" != 0
test "$(dpkg --print-architecture)" = amd64
export LC_ALL=C SOURCE_DATE_EPOCH=1796644800
recipe=$(dirname "$(realpath "$0")")
cd "$1"
if test -e sqlite3.deb || test -L sqlite3.deb; then exit 1; fi
mkdir build
cd build
python3 - "$recipe/cli-inputs.json" "$2" <<'PY'
import hashlib
import json
from pathlib import Path
import subprocess
import sys

spec = json.loads(Path(sys.argv[1]).read_bytes())
src = Path(sys.argv[2])
if (not src.is_absolute() or spec["schemaVersion"] != 1 or spec["deployPermission"] is not False
        or spec["approval"] != "isolated-trial-only"):
    sys.exit("Expected absolute inputs path and isolated trial lock")


def verify(name, digest, algorithm="sha256"):
    f = src / name
    if f.is_symlink() or not f.is_file() or f.stat().st_size > 17_000_000:
        sys.exit("Unexpected archive for " + name)
    with f.open("rb") as stream:
        if hashlib.file_digest(stream, algorithm).hexdigest() != digest:
            sys.exit("Wrong digest for " + name)
    return f


archive = verify("sqlite-src-3550000.zip", spec["source"]["sha3_256"], "sha3_256")
subprocess.run(["unzip", "-q", archive], check=True)
for name, data in spec["sysroot"].items():
    path = verify(name + ".deb", data["sha256"])
    subprocess.run(["dpkg-deb", "-x", path, "sysroot"], check=True)
Path("flags").write_text(" ".join("-DSQLITE_" + f for f in spec["compileOptions"]))
Path("version").write_text(spec["version"])
Path("expected").write_text(spec["sha256"] + "  sqlite3.deb\n")
PY
root=$PWD/sysroot
lib=$root/lib/x86_64-linux-gnu
dev=$root/usr/lib/x86_64-linux-gnu
ln -sf ../lib/x86_64-linux-gnu/ld-linux-x86-64.so.2 "$root/lib64/ld-linux-x86-64.so.2"
src=sqlite-src-3550000
cd "$src"
# Generate SQLite's grammar with LIMIT support before building the amalgamation.
./configure --disable-tcl --enable-update-limit
make -j1 sqlite3.c shell.c
cd ..
mkdir -p pkg/DEBIAN pkg/usr/bin pkg/usr/share/doc/sqlite3 pkg/usr/share/man/man1
# Link directly to the Bookworm libraries. The -dev symlinks are absolute.
# shellcheck disable=SC2046
gcc --sysroot="$root" -B"$dev/" -L"$dev" -DHAVE_ISNAN -std=gnu11 -O2 -fPIE -pie -fstack-protector-strong \
    -D_FORTIFY_SOURCE=2 -Wformat -Werror=format-security -Wl,-z,relro,-z,now \
    -ffile-prefix-map="$PWD"=. -I"$src" -DHAVE_READLINE=1 -DSQLITE_HAVE_ZLIB=1 \
    -DSQLITE_ENABLE_DBDATA \
    $(cat flags) "$src/shell.c" "$src/sqlite3.c" -Wl,-rpath-link,"$lib" \
    "$lib/libreadline.so.8" "$lib/libz.so.1" -lm -ldl -lpthread -o pkg/usr/bin/sqlite3
strip --strip-unneeded pkg/usr/bin/sqlite3
cp "$src/LICENSE.md" pkg/usr/share/doc/sqlite3/copyright
gzip -n -9 < "$src/sqlite3.1" > pkg/usr/share/man/man1/sqlite3.1.gz
cat > pkg/DEBIAN/control <<EOF
Package: sqlite3
Version: $(cat version)
Architecture: amd64
Section: database
Priority: optional
Maintainer: Utilibre <admin@utilibre.org>
Depends: libc6 (>= 2.36), libreadline8, zlib1g
Description: SQLite 3 command-line shell for Utilibre's Bookworm Kuma image
 Includes its own upstream SQLite engine. Leaves libsqlite3-0 unchanged.
EOF
(cd pkg && md5sum usr/bin/sqlite3 usr/share/doc/sqlite3/copyright usr/share/man/man1/sqlite3.1.gz > DEBIAN/md5sums)
find pkg -exec touch -d "@$SOURCE_DATE_EPOCH" {} +
dpkg-deb --root-owner-group --threads-max=1 --build pkg ../sqlite3.deb
cd ..
sha256sum -c build/expected
