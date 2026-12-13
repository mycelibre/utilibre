ARG BASE
FROM ${BASE}
USER 0:0
RUN --mount=type=bind,target=/input,readonly node /input/replace.cjs && \
    rm -r /grist/static && mkdir /grist/static
COPY generated/static/ /grist/static/
COPY generated/version.* /grist/_build/app/common/
COPY application/package.json application/yarn.lock /grist/
COPY worker/package.json worker/yarn.lock /grist/sandbox/pyodide/worker/
COPY leaves/package.json leaves/package-lock.json /opt/utilibre-grist-reviewed-leaves/
USER 1000:1000
