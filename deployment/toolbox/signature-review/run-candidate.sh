#!/usr/bin/env bash
# No package acquisition or deployment. Use a disposable worker, prepared as documented.
set -euo pipefail
umask 022
[[ $EUID == 0 && $# == 2 && $2 =~ ^(install|build|airgap|browser|trial-stage|trial-airgap|trial-browser|trial-workflows)$ ]] || exit 2
d=$(realpath -e "$1")
[[ $d =~ ^/var/tmp/codex/bento-[a-zA-Z0-9-]+(/candidate)?$ && ! -S "$d/work/docker.sock" ]] || exit 2
chrome=$(realpath -e "${BENTO_HEADLESS_SHELL_DIR:?Supply reviewed browser folder}")
bwrap=$(realpath -e "${BWRAP:-$(command -v bwrap)}")
export TMPDIR="$d/tmp"
if [[ $2 == build ]]; then
    free -g
    (( $(awk '/MemAvailable:/{print int($2/1048576)}' /proc/meminfo) >= 13 ))
fi
(( $(df -Pk "$d" | awk 'END {print $4}') >= 8388608 ))
ulimit -c 0 -n 1024 -f 524288
cpus=${BENTO_CPUS:-0,1}
[[ $cpus =~ ^[0-9]+,[0-9]+$ ]]
timeout -k 10 760 taskset --cpu-list "$cpus" unshare -nm --propagation private -- /bin/bash -ec '
    ip link set lo up
    [[ $(ip -o link |wc -l) == 1 ]]
    work_mount=--bind
    if [[ $4 == browser || $4 == trial-browser || $4 == trial-workflows ]]; then work_mount=--ro-bind; fi
    exec "$3" --clearenv --die-with-parent --new-session --unshare-pid --unshare-ipc --unshare-uts --hostname bento-candidate \
      --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/sbin /sbin --symlink usr/lib /lib --symlink usr/lib64 /lib64 \
      --dev /dev --proc /proc --dir /etc --ro-bind "$1/hosts" /etc/hosts --ro-bind "$1/group" /etc/group --ro-bind "$1/passwd" /etc/passwd \
      --ro-bind /etc/fonts /etc/fonts --dir /var --dir /var/tmp --dir /var/tmp/codex --dir /home \
      --ro-bind "$1/node" /node --ro-bind "$1/in" /inputs --ro-bind "$1/assets" /assets --ro-bind "$1/sandbox" /sandbox \
      --ro-bind "$2" /chrome --bind "$1/home" /home/test --bind "$1/tmp" /var/tmp/codex/bento-tmp \
      --symlink var/tmp/codex/bento-tmp /tmp "$work_mount" "$1/work" /var/tmp/codex/bento-work --bind "$1/npm" /var/tmp/codex/bento-cache \
      --chdir /var/tmp/codex/bento-work --setenv TMPDIR /var/tmp/codex/bento-tmp --setenv HOME /home/test \
      --setenv PATH /node/bin:/usr/bin:/usr/sbin --setenv LC_ALL C.UTF-8 --setenv TZ UTC --setenv npm_config_offline true \
      --setenv npm_config_cache /var/tmp/codex/bento-cache --setenv UV_THREADPOOL_SIZE 2 --setenv RAYON_NUM_THREADS 2 \
      /usr/bin/setpriv --reuid=65534 --regid=65534 --clear-groups --no-new-privs --bounding-set=-all /bin/bash -ec "
        if [[ \$1 == browser ]]; then
            exec timeout 120 node /sandbox/check-page.mjs site /chrome/chrome-headless-shell
        fi
        if [[ \$1 == trial-browser ]]; then
            exec timeout 120 node /sandbox/check-page.mjs trial-site /chrome/chrome-headless-shell
        fi
        if [[ \$1 == trial-workflows ]]; then
            exec timeout 340 node /sandbox/check-page.mjs trial-site /chrome/chrome-headless-shell --workflows
        fi
        exec node /sandbox/prepare-candidate.mjs \"\$1\"
      " sh "$4"
' sh "$d" "$chrome" "$bwrap" "$2"
