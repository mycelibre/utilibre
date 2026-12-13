ARG BASE=sqlite-native:218d0bd51aa846e8
FROM ${BASE}
USER 0:0
RUN --mount=type=bind,target=/input,readonly \
    node -e 'const p=require("/grist/node_modules/cross-spawn/package.json");require("node:assert/strict").equal(p.version,"7.0.6")' && \
    rm -r /grist/node_modules/cross-spawn && \
    install -d -m 0755 /grist/node_modules/cross-spawn && \
    tar -xzf /input/cross-spawn-7.1.1.tgz --strip-components=1 --no-same-owner -C /grist/node_modules/cross-spawn && \
    install -m 0644 /input/package.json /input/yarn.lock /grist/ && \
    node /input/check.cjs
USER 1000:1000
