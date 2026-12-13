ARG EXACT_PARENT
FROM node:24-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1 AS locked
WORKDIR /locked
COPY --chmod=0644 package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --fund=false --cache /tmp/locked-npm-cache && rm -rf /tmp/locked-npm-cache

FROM ${EXACT_PARENT}
USER 0
ARG RUNTIME_USER
RUN rm -rf node_modules/ws node_modules/engine.io
COPY --chmod=0644 package.json package-lock.json ./
COPY --from=locked /locked/node_modules/.package-lock.json ./node_modules/.package-lock.json
COPY --from=locked /locked/node_modules/ws/ ./node_modules/ws/
COPY --from=locked /locked/node_modules/engine.io/ ./node_modules/engine.io/
USER ${RUNTIME_USER}
