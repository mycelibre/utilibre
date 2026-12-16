#!/usr/bin/env bash
# No network, host service state, container socket or production deployment.
set -euo pipefail
umask 022
[[ $EUID == 0 && $# == 2 && $2 =~ ^trial-(install|build|docs)$ ]] || exit 2
d=$(realpath -e "$1")
[[ $d =~ ^/var/tmp/codex/bento-[a-zA-Z0-9-]+(/candidate)?$ ]]
bwrap=$(realpath -e "${BWRAP:-$(command -v bwrap)}")
export TMPDIR="$d/tmp"
if [[ $2 != trial-install ]]; then
    free -g
    (( $(awk '/MemAvailable:/{print int($2/1048576)}' /proc/meminfo) >= 15 ))
fi
(( $(df -Pk "$d" | awk 'END {print $4}') >= 8388608 ))
[[ $(sha256sum "$d/alpine/usr/local/bin/node" | cut -d' ' -f1) == 78465b20b5455f64d2dbbd9e8b38470cfc23ad3abe4cdc9a00dc5e050eee70fb ]]
# VitePress opens the localized documentation pages concurrently.
ulimit -c 0 -n 8192 -f 524288
cpus=${BENTO_CPUS:-0,1}
[[ $cpus =~ ^[0-9]+,[0-9]+$ ]]
timeout -k 10 760 taskset --cpu-list "$cpus" unshare -nm --propagation private -- /bin/bash -ec '
    ip link set lo up
    [[ $(ip -o link |wc -l) == 1 ]]
    exec "$2" --clearenv --die-with-parent --new-session --unshare-pid --unshare-ipc --unshare-uts --hostname bento-alpine \
      --cap-drop ALL --cap-add CAP_SETUID --cap-add CAP_SETGID --ro-bind "$1/alpine" / --dev /dev --proc /proc \
      --ro-bind "$1/in" /inputs --ro-bind "$1/assets" /assets --ro-bind "$1/sandbox" /sandbox \
      --bind "$1/home" /home/node --bind "$1/tmp" /var/tmp/codex/bento-tmp --bind "$1/tmp" /tmp \
      --bind "$1/work" /var/tmp/codex/bento-work --bind "$1/npm" /var/tmp/codex/bento-cache \
      --chdir / --setenv TMPDIR /var/tmp/codex/bento-tmp --setenv HOME /home/node \
      --setenv PATH /usr/local/bin:/usr/bin:/bin --setenv LC_ALL C.UTF-8 --setenv TZ UTC --setenv npm_config_offline true \
      --setenv npm_config_cache /var/tmp/codex/bento-cache --setenv UV_THREADPOOL_SIZE 2 --setenv RAYON_NUM_THREADS 2 \
      /bin/su -p -s /bin/sh nobody -c "
        set -eu
        test \$(id -u) = 65534
        grep -qE \"^CapEff:[[:space:]]+0+$\" /proc/self/status
        grep -qE \"^NoNewPrivs:[[:space:]]+1$\" /proc/self/status
        cd /var/tmp/codex/bento-work
        test \$(npm -v) = 11.19.0
        exec node /sandbox/prepare-candidate.mjs $3
      "
' sh "$d" "$bwrap" "$2"
