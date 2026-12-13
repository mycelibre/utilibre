ARG BASE
FROM ${BASE}
RUN --network=none --mount=type=bind,source=packages,target=/payload,readonly set -eu; \
    dpkg --install /payload/*.deb; \
    test -z "$(dpkg --audit)"
