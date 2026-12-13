ARG BASE_IMAGE=utilibre-maintenance-simplelogin-web:20261128
FROM ${BASE_IMAGE}

USER root
# Purge only these build-time packages. Keep runtime SONAMEs and security pins.
RUN --network=none set -eu; \
    DEBIAN_FRONTEND=noninteractive apt-get -y purge \
        binutils binutils-common binutils-x86-64-linux-gnu cmake-data cpp cpp-11 \
        dpkg-dev gcc gcc-11 libbinutils libc-dev-bin libc6-dev libcrypt-dev \
        libctf0 libgcc-11-dev libnsl-dev libre2-dev libtirpc-dev linux-libc-dev manpages-dev; \
    apt-get check; \
    test ! -e /usr/include/linux/version.h; \
    test ! -e /usr/bin/gcc
USER 1000:1000
