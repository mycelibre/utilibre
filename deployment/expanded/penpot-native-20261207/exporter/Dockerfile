FROM utilibre-penpot-exporter:2.19.5-libc-crypto-20261207

USER root
RUN --mount=type=bind,source=packages,target=/packages,readonly \
    set -eu; \
    cd /packages; \
    printf '%s  %s\n' 22c6ad0b326265497e1aca4a80344f225428e019a9291c54b7aa29b6de47c771 SHA256SUMS | sha256sum --strict --check; \
    sha256sum --strict --check SHA256SUMS; \
    test "$(find . -maxdepth 1 -name '*.deb' | wc -l)" -eq "$(wc -l < SHA256SUMS)"; \
    DEBIAN_FRONTEND=noninteractive dpkg --force-confold -i /packages/*.deb; \
    test -z "$(dpkg --audit)"; \
    for soname in libexpat.so.1 liblzma.so.5; do \
        test -f "/opt/imagick/lib/deps/$soname"; \
        test -f "/usr/lib/x86_64-linux-gnu/$soname"; \
        ln -sfn "/usr/lib/x86_64-linux-gnu/$soname" "/opt/imagick/lib/deps/$soname"; \
    done

USER penpot:penpot
