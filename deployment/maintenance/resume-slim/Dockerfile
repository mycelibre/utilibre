ARG APPLICATION=utilibre-signed-resume:20261207-2ab3cbbe84cd
FROM ${APPLICATION} AS application
USER root
COPY review/ /review/
RUN ["node", "/review/update-cross-spawn.cjs"]

FROM gcr.io/distroless/nodejs24-debian13@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6
COPY --from=application /app /app
COPY --from=application /usr/local/bin/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY --from=application /opt/yarn-v1.22.22 /opt/yarn-v1.22.22
COPY --from=application /usr/local/lib/node_modules/corepack /usr/local/lib/node_modules/corepack
COPY --from=application --chown=1000:1000 /home/node /home/node
COPY root/ /
ENV NODE_VERSION=24.23.0 YARN_VERSION=1.22.22 NODE_ENV=production PORT=3000 LOCAL_STORAGE_PATH=/app/data
USER 1000:1000
WORKDIR /app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 CMD ["node","-e","fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/api/health`).then((r) => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1));"]
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node","apps/server/dist/index.mjs"]
