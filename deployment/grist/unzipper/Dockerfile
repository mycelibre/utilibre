ARG BASE=utilibre-glibc-u6:ab4f9f3712a7ab35
FROM ${BASE}
USER 0:0
RUN --mount=type=bind,target=/input,readonly \
    node -e 'require("node:assert/strict").equal(require("/grist/node_modules/unzipper/package.json").version, "0.10.11")' && \
    rm -r /grist/node_modules/unzipper && \
    install -d -m 0755 /grist/node_modules/unzipper && \
    tar -xzf /input/unzipper-0.12.5.tgz --strip-components=1 --no-same-owner -C /grist/node_modules/unzipper && \
    for item in fs-extra:11.3.1 jsonfile:6.2.0 node-int64:0.4.0 universalify:2.0.1; do \
      name="${item%:*}"; version="${item#*:}"; target="/grist/node_modules/unzipper/node_modules/$name"; \
      install -d -m 0755 "$target"; \
      tar -xzf "/input/$name-$version.tgz" --strip-components=1 --no-same-owner -C "$target" || exit; \
    done && \
    install -m 0644 /input/package.json /input/yarn.lock /grist/ && \
    node /input/check.cjs
USER 1000:1000
