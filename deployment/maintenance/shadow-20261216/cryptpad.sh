#!/bin/sh
# CryptPad's Bookworm image includes dpkg but no apt-get.
# Require the external APT plan for this exact status file before the trial.
set -eu
# Only run in a disposable user namespace with a private process filesystem.
read -r inside outside count < /proc/self/uid_map
test "$inside" = 0 && test "$outside" -gt 0 && test "$count" -ge 65536 || exit 1
if command -v apt-get >/dev/null; then exit 1; fi
cd /tmp/updates
sha256sum -c <<'HASHES'
3680292a3d5c5037ca6e8167764143cd20c637d31e50a75421fe8da03b764713  /var/lib/dpkg/status
ac9301a38a247104e733d1237de1bf335f7a3c17d390dac7205552e6e5deca58  login.deb
f20781e7c046a253514c16d0d3ef2acf7961151952cf3d1e3b44f6d05a6f27f9  passwd.deb
HASHES
export DEBIAN_FRONTEND=noninteractive
dpkg --no-act --install ./login.deb ./passwd.deb
dpkg --install ./login.deb ./passwd.deb
for p in login passwd; do
    test "$(dpkg-query -W -f='${Version} ${db:Status-Status}' "$p")" = '1:4.13.1+dfsg1-0+deb12u1 installed'
done
