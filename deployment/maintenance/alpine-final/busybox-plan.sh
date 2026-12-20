#!/bin/sh
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# Read-only trial for one reviewed image. See docs/records/maintenance-2026-12-17.md.
set -eu
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin
[ "$(id -u)" = 65534 ] && [ "$#" -ge 2 ] && [ "$#" -le 3 ] || exit 2
branch=$1
# Two arguments replay the original December 17 inputs. Never infer a newer pin.
profile=${3-20261217}
image=$2
case "$image" in ''|*[!0-9a-f]*) exit 2;; esac
[ "${#image}" = 64 ] || exit 2
case "$branch/$profile" in
  3.22/20261220) revision=24;;
  3.22/20261217) revision=23;;
  3.23/20261220) revision=34;;
  3.23/20261217) revision=33;;
  3.24/20261220) revision=35;;
  3.24/20261217) revision=34;;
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
case "$branch/$profile" in
  3.22/20261220) sha256sum -c - >/dev/null <<'PINS'
1c3138a1842c863c899d5d5a4b49aef813eae37ebbe94649f3382cde0fdd86c1  ./busybox-1.37.0-r24.apk
8ec24d6982d3c74bc27c45acb0fc89e402da5afcab51bb92afc6f2d2a30f5197  ./busybox-binsh-1.37.0-r24.apk
3d24ab37673b49eb45f3be3c69966150d36edc0d3973ab293be32aaf4cfe716d  ./ssl_client-1.37.0-r24.apk
PINS
    ;;
  3.22/20261217) sha256sum -c - >/dev/null <<'PINS'
dd82f279f87e70bda07c0a4eb107e93ffeb73767444705133e14cb5110954fb8  ./busybox-1.37.0-r23.apk
163a67059aaf89cff52e96ba83014103bebfdc6bf0ab89cd7d66ee7703768686  ./busybox-binsh-1.37.0-r23.apk
5b62c35a6baebd00d3539a3b397afd8f316343bdf8b8af54e7657d6b1545f110  ./ssl_client-1.37.0-r23.apk
PINS
    ;;
  3.23/20261220) sha256sum -c - >/dev/null <<'PINS'
fa7fad070289ba79cc3c776f0f4155213a9dc004832ffea9bb8a780ca37ed163  ./busybox-1.37.0-r34.apk
c05e9ff1e83dcaafa69e8b2cddd20d14333efd261b21942cd25eae91b73c6ec4  ./busybox-binsh-1.37.0-r34.apk
3b9f089cdf83b7191dd3f78ddfdc164d9e2f877df08948b712d91a95c2badc26  ./ssl_client-1.37.0-r34.apk
PINS
    ;;
  3.23/20261217) sha256sum -c - >/dev/null <<'PINS'
bb74a518d9ceb18f21f5c2ef24072d0decaa7f5e446c5b790826694ff60bac72  ./busybox-1.37.0-r33.apk
235149f6e145b590e73e2ff6ae85a89d5440ef00e9062532b1ad7a70bfc77d15  ./busybox-binsh-1.37.0-r33.apk
a7a0c8e36bd8b529b311e96dbb0e566ddd945906b2f42a525699805d7b801ca6  ./ssl_client-1.37.0-r33.apk
PINS
    ;;
  3.24/20261220) sha256sum -c - >/dev/null <<'PINS'
a3b1ce37f7196f6996a01815b530cbabbef2240880d453302b5a6e5bc9f24dc2  ./busybox-1.37.0-r35.apk
be137b9cc3e728ce2535d1f32eaeb7700865e7595562c61a2962913e21bf7b6e  ./busybox-binsh-1.37.0-r35.apk
80d68aab6e9dbab419e3c0b1db4ad09ba3bd383fcb70661508fc2f1a2625bbcf  ./ssl_client-1.37.0-r35.apk
PINS
    ;;
  3.24/20261217) sha256sum -c - >/dev/null <<'PINS'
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
