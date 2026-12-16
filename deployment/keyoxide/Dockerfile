FROM node:24.22.3-alpine3.24@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS app
WORKDIR /app
COPY runtime/ .
ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=160 ENABLE_MAIN_MODULE=true ENABLE_PROXY_MODULE=false \
    DOMAIN=keyoxide.utilibre.org PROXY_HOSTNAME=keyoxide.utilibre.org SCHEME=https PROXY_SCHEME=https \
    COMMIT_SHA=3f51dc5c8cd53af0a3f123856620fad3c02c07fb COMMIT_BRANCH=5.1.0
USER node
ENTRYPOINT ["node","dist/index.js"]

FROM nginxinc/nginx-unprivileged:1.30.5-alpine@sha256:15c994d10d6d78658721c3bcafff14cb281fba2a4bdf9d5ba92c416a472516e3 AS gateway
COPY nginx.conf /etc/nginx/nginx.conf
COPY utilibre-source.tar.gz /srv/utilibre-source.tar.gz
USER 101:101
ENTRYPOINT ["nginx","-g","daemon off;"]
