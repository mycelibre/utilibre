FROM node:24.22.3-alpine3.24@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS base
RUN apk add --no-cache --upgrade musl=1.2.6-r3 musl-utils=1.2.6-r3 \
    libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 zlib=1.4-r0 \
    busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 ssl_client=1.37.0-r32

FROM base AS build
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --ignore-scripts --no-audit
COPY . /app/
RUN npm run compile && npm prune --omit=dev --ignore-scripts --no-audit

FROM base
WORKDIR /app/server
ENV NODE_ENV=production
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/ /app/
USER node
CMD ["node", "app.js"]
