FROM node:22.23.4-bookworm-slim@sha256:4b150b48b4116e2a22f2c39cc27025fbf4f153e2078fd3b14d159fdb5c7279da AS frontend
WORKDIR /src
ENV ASTRO_TELEMETRY_DISABLED=1
COPY frontend/package*.json ./
RUN npm ci --engine-strict --ignore-scripts --no-audit --no-fund
COPY frontend/ ./
RUN npm run build
FROM bellamy/candlr:2.0.0@sha256:c627f123c164148c9b9e89ffae5423da6e21cb927e557620b957aabb77facaeb
RUN rm -rf /app/frontend/dist /app/frontend/node_modules
COPY --from=frontend /usr/local/bin/node /usr/local/bin/node
COPY --from=frontend /src/package.json /src/package-lock.json /app/frontend/
COPY --from=frontend /src/node_modules /app/frontend/node_modules
COPY --from=frontend /src/dist /app/frontend/dist
