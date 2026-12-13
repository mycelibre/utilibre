ARG BASE
FROM ${BASE}
USER root
RUN node -e 'const fs=require("node:fs"); for(const p of ["apps/web/.next","apps/web/node_modules","node_modules/.pnpm","node_modules/fast-uri"])fs.rmSync("/app/"+p,{recursive:true});'
COPY --chown=nextjs:nodejs app/ /app/
RUN node -e 'const a=require("node:assert/strict");a.equal(require("./apps/web/node_modules/next/package.json").version,"16.4.6");a.equal(require("fast-uri/package.json").version,"3.1.9");a.equal(require("prisma/package.json").version,"7.10.0")'
USER nextjs
