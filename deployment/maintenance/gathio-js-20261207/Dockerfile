ARG BASE
FROM ${BASE}
USER 0:0
RUN --mount=type=bind,target=/input,readonly node /input/replace.cjs
COPY package.json /srv/gathio/package.json
USER 1000:1000
