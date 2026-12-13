FROM utilibre-penpot-frontend:2.19.5-libc-crypto-20261207

USER root
RUN --mount=type=bind,source=packages,target=/packages,readonly \
    set -eu; \
    cd /packages; \
    printf '%s  %s\n' 570c5cd140dc605af7799518254a54156a184435a97adc975b7b204e2ae5b4b2 SHA256SUMS | sha256sum --strict --check; \
    sha256sum --strict --check SHA256SUMS; \
    test "$(find . -maxdepth 1 -name '*.deb' | wc -l)" -eq "$(wc -l < SHA256SUMS)"; \
    DEBIAN_FRONTEND=noninteractive dpkg --force-confold -i /packages/*.deb; \
    test -z "$(dpkg --audit)"

USER penpot:penpot
