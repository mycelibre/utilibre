#!/bin/sh
set -eu
root=/home/ubuntu/freetools
source=/opt/utilibre/community-src/biblioreads-utilibre-p1
config=$root/deployment/community
if [ "${1:-}" = --render-next ] || grep -Fqx '    image: utilibre-biblioreads:next-15.5.29-20261211' "$config/compose.biblioreads.yaml"; then
  umask 022
  public=/opt/utilibre/toolbox-public/biblioreads-utilibre.tar.gz
  case "$#" in
    0) exec 9</var/lib/utilibre-maintenance/package-release.lock; flock -x 9 ;;
    2) test "$1" = --render-next; test ! -e "$2" ;;
    *) exit 2 ;;
  esac
  work=$(mktemp -d /dev/shm/biblioreads-publish-XXXXXX)
  trap 'rm -rf -- "$work"' EXIT
  revision=9508abc64c6b35eef366e041fef47554f0ee888a
  git clone -q --shared --no-checkout "$source" "$work/tree"
  git -C "$work/tree" checkout -q --detach "$revision"
  git -C "$work/tree" apply --whitespace=nowarn "$config/biblioreads-source.patch"
  git -C "$work/tree" apply --whitespace=nowarn "$config/biblioreads-next-15.5.29.patch"
  tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --exclude=.git --exclude=node_modules --exclude=.next --exclude='.env*' -cf "$work/source.tar" -C "$work/tree" .
  gzip -n -c "$work/source.tar" >"$work/source.tar.gz"
  if [ "$#" = 2 ]; then
    cp "$work/source.tar.gz" "$2"
  elif ! cmp -s "$public" "$work/source.tar.gz"; then
    test "$(df --output=avail -B1 "$public" | tail -1)" -gt "$((8589934592 + $(stat -c %s "$work/source.tar.gz") + 4194304))"
    backup=$(mktemp -d /opt/utilibre/source-update-biblioreads-XXXXXX)
    ln "$public" "$backup/biblioreads-utilibre.tar.gz"
    next=$(mktemp "${public}.XXXXXX")
    install -m 0644 "$work/source.tar.gz" "$next"
    mv -T "$next" "$public"
  fi
  sha256sum "$work/source.tar.gz"
  exit 0
fi
test "$(git -C "$source" rev-parse HEAD)" = 9508abc64c6b35eef366e041fef47554f0ee888a
cp "$root/deployment/community/Dockerfile.biblioreads" "$source/Dockerfile.utilibre"
mkdir -p "$source/deployment"
cp "$root/deployment/community/compose.biblioreads.yaml" "$root/deployment/community/biblioreads-gateway.conf" "$root/deployment/community/additions-firewall.sh" "$root/deployment/toolbox/firewall.sh" "$source/deployment/"
git -C "$source" add -N utilibre-preload.cjs pages/api/image.js middleware.js tests/utilibre.cjs .dockerignore UTILIBRE-SOURCE.txt Dockerfile.utilibre deployment
git -C "$source" diff HEAD --binary > "$root/deployment/community/biblioreads-source.patch"
if test -f /opt/utilibre/toolbox-public/biblioreads-utilibre.tar.gz; then
  backup=$(mktemp -d /opt/utilibre/source-update-biblioreads-XXXXXX)
  cp /opt/utilibre/toolbox-public/biblioreads-utilibre.tar.gz "$backup/"
fi
tar --exclude=.git --exclude=node_modules --exclude=.next --exclude='.env*' -czf /opt/utilibre/toolbox-public/biblioreads-utilibre.tar.gz -C "$source" .
chmod 644 /opt/utilibre/toolbox-public/biblioreads-utilibre.tar.gz
sha256sum /opt/utilibre/toolbox-public/biblioreads-utilibre.tar.gz
