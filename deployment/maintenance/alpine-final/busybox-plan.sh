#!/bin/sh
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# Read-only trial for one reviewed image. See docs/records/maintenance-2026-12-17.md.
set -eu
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin
[ "$(id -u)" = 65534 ] && [ "$#" = 2 ] || exit 2
branch=$1
image=$2
case "$image" in ''|*[!0-9a-f]*) exit 2;; esac
[ "${#image}" = 64 ] || exit 2
case "$branch" in
  3.22) revision=23;;
  3.23) revision=33;;
  3.24) revision=34;;
  *) exit 2;;
esac
base=/var/tmp/codex/packages
cd "$base/$branch"
root=$base/$branch/$image
[ "$(realpath "$root")" = "$root" ]
for f in etc/alpine-release etc/apk/arch etc/apk/world lib/apk/db/installed; do
  [ -s "$root/$f" ] && [ "$(realpath "$root/$f")" = "$root/$f" ] || exit 2
done
[ "$(cat "$root/etc/apk/arch")" = x86_64 ]
case "$(cat "$root/etc/alpine-release")" in "$branch".*) ;; *) exit 2;; esac
version=1.37.0-r$revision
set -- "./busybox-$version.apk" "./busybox-binsh-$version.apk" "./ssl_client-$version.apk"
case "$branch" in
  3.22) sha256sum -c - >/dev/null <<'PINS'
dd82f279f87e70bda07c0a4eb107e93ffeb73767444705133e14cb5110954fb8  ./busybox-1.37.0-r23.apk
163a67059aaf89cff52e96ba83014103bebfdc6bf0ab89cd7d66ee7703768686  ./busybox-binsh-1.37.0-r23.apk
5b62c35a6baebd00d3539a3b397afd8f316343bdf8b8af54e7657d6b1545f110  ./ssl_client-1.37.0-r23.apk
PINS
    ;;
  3.23) sha256sum -c - >/dev/null <<'PINS'
bb74a518d9ceb18f21f5c2ef24072d0decaa7f5e446c5b790826694ff60bac72  ./busybox-1.37.0-r33.apk
235149f6e145b590e73e2ff6ae85a89d5440ef00e9062532b1ad7a70bfc77d15  ./busybox-binsh-1.37.0-r33.apk
a7a0c8e36bd8b529b311e96dbb0e566ddd945906b2f42a525699805d7b801ca6  ./ssl_client-1.37.0-r33.apk
PINS
    ;;
  3.24) sha256sum -c - >/dev/null <<'PINS'
2e1cdc1b658f482e97ce8d58edea938e3673f6a2bea9055d12db7166948181ef  ./busybox-1.37.0-r34.apk
75f91880569d1342c8a88fb053892e9b549eca0343dd87b9f121a40e7d8c0a88  ./busybox-binsh-1.37.0-r34.apk
c597b511431c129f2e3b942560e345da52a7bfcb800dd89082b6a9b75224e66e  ./ssl_client-1.37.0-r34.apk
PINS
    ;;
esac
# These two world files still name the prior package checksums. Supply the
# authenticated packages already installed so apk can reconcile the pins.
# Reject any plan that would change a fourth package.
case "$branch/$image" in
  3.23/07016b274f2bc3c915369de4a79c0c7ecf910ae313be194bbfa6a53aa56d165c)
    sha256sum -c - >/dev/null <<PINS
e13cfe9790f697e9ee482063aa3b579b80876036e1a841720a11c65db4ea445c  $root/etc/apk/world
102a23bd0406fe09627f6e2c202e64ce4a3a1f310c68e441b049b876506c124a  $root/lib/apk/db/installed
53dd39ba2dff70c2252ea81ee727289341ea28735e8e2d4f3664f9e5e5c21763  ./libexpat-2.11.0-r0.apk
93bc5308483fcc6566e0ccef79cc14bbf0f17360974794e28040f48b5763889b  ./nginx-1.28.3-r12.apk
PINS
    set -- "$@" ./libexpat-2.11.0-r0.apk ./nginx-1.28.3-r12.apk
    ;;
  3.24/b20839d639ec4efe85fb9ff7b1052a486663915d7fcf81f995d44df08ebcea0d)
    sha256sum -c - >/dev/null <<PINS
0694b5be56e7ac2659ce0f03751e8bf0b200447e24b4fc073d3bc8af2e7f903c  $root/etc/apk/world
d10c378dacfe23beed2e8ed589e58486e64f35b7c8c5e6af24309d65694e697b  $root/lib/apk/db/installed
3779d8b0dfac33f82fd4ca0749318066e6beabe77cd788aa2d9f502e74a87b07  ./libexpat-2.11.0-r0.apk
PINS
    set -- "$@" ./libexpat-2.11.0-r0.apk
    ;;
esac
for f do [ -f "$f" ] && [ ! -L "$f" ] || exit 2; done
apk --no-network verify "$@" >/dev/null
# Supply only the database and world from the image. Never execute its scripts.
plan=$(apk --root "$root" --no-network --keys-dir /etc/apk/keys \
  --repositories-file /dev/null --no-cache --simulate add --upgrade "$@")
printf '%s\n' "$plan" | awk -v target="$version" '
  BEGIN { want["busybox"]=want["busybox-binsh"]=want["ssl_client"]=1 }
  NR <= 3 {
    if ($1 != "(" NR "/3)" || $2 != "Upgrading" || !want[$3] ||
        $4 !~ /^\(1\.37\.0-r[0-9]+$/ || $5 != "->" || $6 != target ")" || NF != 6) exit 1
    delete want[$3]
    next
  }
  NR != 4 || $1 != "OK:" { exit 1 }
  END { if (NR != 4) exit 1 }
'
printf '%s\n' "$plan"
