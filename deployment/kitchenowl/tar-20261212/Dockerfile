FROM utilibre-curl-kitchenowl:8.23.0-deb13u1-utilibre2-20261211
USER 0:0
RUN --mount=type=bind,source=tar.deb,target=/tmp/role-tar.deb,readonly \
  set -eu; test "$(dpkg-query -W -f='${Version}' tar)" = 1.35+dfsg-3.1; \
  echo '3bdbaa9d4934479cb294656e6afbf84832943befe69148c8efe9657200b810c1  /tmp/role-tar.deb' | sha256sum -c -; \
  echo '38adf50825f773d353d6bda1a7cd70c22f8877823e44821c1d2bd0a52ddc3871  /usr/bin/tar' | sha256sum -c -; \
  DEBIAN_FRONTEND=noninteractive dpkg --force-confold -i /tmp/role-tar.deb; \
  test -z "$(dpkg --audit)"; test "$(readlink -f /usr/sbin/rmt)" = /usr/sbin/rmt-tar; \
  echo 'a017d17b5bbd15d0da833cbc78d7296dbddaaffcabe4d54008421c1a00afba0c  /usr/bin/tar' | sha256sum -c -
USER 1000:1000
