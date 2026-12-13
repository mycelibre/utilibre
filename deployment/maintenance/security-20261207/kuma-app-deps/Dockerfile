FROM utilibre-signed-kuma:20261207-593979f19062@sha256:3c930c6f203ce4d99032e2b1e687b66941667a709b1e723ee844856f0e2bf08f
USER root
RUN --mount=type=bind,target=/updates,readonly node /updates/install.cjs
USER 1000:1000
