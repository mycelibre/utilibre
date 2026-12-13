ARG BASE
FROM ${BASE}
ARG RUNTIME_USER
ARG PACKAGE_MANIFEST_SHA256
USER 0:0
RUN --mount=type=bind,source=packages,target=/packages,readonly \
    set -eu; \
    cd /packages; \
    printf '%s  %s\n' "$PACKAGE_MANIFEST_SHA256" SHA256SUMS | sha256sum --strict -c; \
    sha256sum --strict -c SHA256SUMS; \
    test "$(find . -maxdepth 1 -name '*.deb' | wc -l)" -eq "$(wc -l < SHA256SUMS)"; \
    policy_created=0; \
    if test ! -e /usr/sbin/policy-rc.d; then \
        printf '#!/bin/sh\nexit 101\n' >/usr/sbin/policy-rc.d; \
        chmod 0755 /usr/sbin/policy-rc.d; \
        policy_created=1; \
    fi; \
    DEBIAN_FRONTEND=noninteractive dpkg --force-confold -i /packages/*.deb; \
    if test "$policy_created" = 1; then rm /usr/sbin/policy-rc.d; fi; \
    test -z "$(dpkg --audit)"
USER ${RUNTIME_USER}
