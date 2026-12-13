ARG BASE
FROM ${BASE}
USER root
RUN node -e 'const fs=require("node:fs"); const assert=require("node:assert/strict"); for(const [name,old] of [["engine.io","6.6.10"],["ws","8.21.3"]]){const root="/app/node_modules/"+name;assert.equal(require(root+"/package.json").version,old);fs.rmSync(root,{recursive:true});}'
COPY payload/ /app/node_modules/
RUN node -e 'const a=require("node:assert/strict");const p="/app/node_modules/";a.equal(require(p+"engine.io/package.json").version,"6.6.13");a.equal(require(p+"ws/package.json").version,"8.23.1");require("socket.io");require("engine.io");require("ws")'
USER 1000:1000
