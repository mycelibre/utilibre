ARG BASE
FROM ${BASE}
USER root
RUN rm -rf /usr/app/.next /usr/app/node_modules/next /usr/app/node_modules/fast-uri
COPY standalone/ /usr/app/
COPY static/ /usr/app/.next/static/
RUN node -e 'const a=require("node:assert/strict");a.equal(require("next/package.json").version,"16.4.6");a.equal(require("fast-uri/package.json").version,"3.1.9")'
USER 1000:1000
