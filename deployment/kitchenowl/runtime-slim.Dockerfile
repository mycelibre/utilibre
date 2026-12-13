ARG BASE_IMAGE=utilibre-security-kitchenowl-app:20261126
FROM ${BASE_IMAGE}

USER root
# The vendor wheels are built in a separate build stage. Keep their SONAMEs.
RUN --network=none set -eu; \
    DEBIAN_FRONTEND=noninteractive apt-get -y purge \
        libabsl-dev libc-dev-bin libc6-dev libcrypt-dev libicu-dev libpcre2-dev \
        libre2-dev linux-libc-dev; \
    apt-get check; \
    test ! -e /usr/include/linux/version.h
USER 1000:1000
