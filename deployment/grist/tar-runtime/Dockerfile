ARG BASE_IMAGE
FROM ${BASE_IMAGE}
USER root
RUN --mount=type=bind,source=.,target=/inputs,readonly \
    node /inputs/install.cjs
USER 1000:1000
