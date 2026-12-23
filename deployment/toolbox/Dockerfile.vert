FROM oven/bun:1.3.10@sha256:b86c67b531d87b4db11470d9b2bd0c519b1976eee6fcd71634e73abfa6230d2e AS build
WORKDIR /app
COPY . .
ENV PUB_ENV=production PUB_HOSTNAME=convert.utilibre.org PUB_PLAUSIBLE_URL="" PUB_VERTD_URL="" PUB_DISABLE_ALL_EXTERNAL_REQUESTS=true PUB_DONATION_URL="" PUB_STRIPE_KEY="" PUB_DISABLE_FAILURE_BLOCKS=false
RUN bun install --frozen-lockfile
# Pinned independently against registry package integrity, before extraction.
ADD --checksum=sha256:d00089ce82e1bdf637ddbe42e0c3d41a1ba8cf4c9e825e7fa4d0bb970e844bd4 https://registry.npmjs.org/@ffmpeg/core/-/core-0.12.10.tgz /app/core.tgz
ADD --checksum=sha256:e075989468c5ce0820ac0030044a645a3c979987348b1657b8af6d716b6ad704 https://cdn.jsdelivr.net/npm/@inlang/plugin-message-format@4.6.4/dist/index.js /app/plugin-message-format.js
ADD --checksum=sha256:0c15be7f8f267e645bc82d2f81cd0371efabd2908cb5a04140da6345f06a2d65 https://cdn.jsdelivr.net/npm/@inlang/plugin-m-function-matcher@2.4.6/dist/index.js /app/plugin-m-function-matcher.js
RUN mkdir -p static/ffmpeg && tar -xzf core.tgz --strip-components=3 -C static/ffmpeg package/dist/esm
COPY --from=integration patch-vert-copy.mjs /app/patch-vert-copy.mjs
RUN --network=none bun patch-vert-copy.mjs && bun run build && cmp static/sw.js build/sw.js && cmp static/pandoc.wasm build/pandoc.wasm && cmp static/ffmpeg/ffmpeg-core.wasm build/ffmpeg/ffmpeg-core.wasm
FROM nginxinc/nginx-unprivileged:1.30.5-alpine@sha256:15c994d10d6d78658721c3bcafff14cb281fba2a4bdf9d5ba92c416a472516e3
# Reviewed Alpine vendor fixes; preserve the native unprivileged runtime.
USER root
RUN apk add --no-cache --upgrade tiff=4.7.2-r0 zlib=1.3.2-r1
USER 101
COPY --from=build /app/build /usr/share/nginx/html
COPY --from=build /app/LICENSE /usr/share/nginx/html/LICENSE.txt
ENTRYPOINT ["nginx", "-g", "daemon off;"]
