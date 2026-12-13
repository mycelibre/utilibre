ARG BASE
FROM ${BASE}
USER root
RUN node -e 'const fs=require("node:fs"); for(const p of ["node_modules","apps/server/node_modules","apps/server/dist","apps/web/dist","apps/web/dist-prerender"])fs.rmSync("/app/"+p,{recursive:true});'
COPY --chown=1000:1000 node_modules/ /app/node_modules/
COPY --chown=1000:1000 apps/server/ /app/apps/server/
COPY --chown=1000:1000 apps/web/ /app/apps/web/
COPY --chown=1000:1000 package.json pnpm-lock.yaml pnpm-workspace.yaml /app/
USER 1000:1000
