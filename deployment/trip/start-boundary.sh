#!/bin/sh
set -eu
cd /home/ubuntu/freetools/deployment/trip
mountpoint -q /opt/utilibre/trip/data
[ "$(findmnt -n -o FSTYPE --target /opt/utilibre/trip/data)" = ext4 ]
# The retired gateway has no app or outbound proxy. Fail closed if a
# writer or proxy from the former stack survived a manual profile change.
services=$(docker compose --env-file /opt/utilibre/trip/private/runtime.env --profile retired-account ps --status running --services)
if printf '%s\n' "$services" | grep -Eq '^(app|proxy)$'; then
  echo 'TRIP writer or proxy is still active. Review the retirement.' >&2
  exit 1
fi
