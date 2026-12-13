ARG BASE
FROM ${BASE} AS previous
FROM previous
USER root
RUN node -e 'require("node:fs").rmSync("/app/node_modules", {recursive: true})'
COPY node_modules/ /app/node_modules/
COPY --from=previous /app/node_modules/better-sqlite3/build/Release/better_sqlite3.node /app/node_modules/better-sqlite3/build/Release/better_sqlite3.node
RUN node -e 'const assert=require("node:assert/strict");const p=require("better-sqlite3");assert.equal(new p(":memory:").prepare("SELECT 1 AS n").get().n,1);assert.equal(require("bcrypt").compareSync("fixture",require("bcrypt").hashSync("fixture",4)),true);'
USER 1000:1000
