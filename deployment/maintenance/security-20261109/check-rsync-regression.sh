#!/bin/sh
# Official, small synthetic collision tests, isolated from production/network.
set -eu
test -f /.dockerenv
test "$(id -u)" = 65534
printf '%s\n' '0af6a698f50dbc7ea7ca3fa436a5fd45e7c939b5de4bbf834c4a2a441a905258  /old.deb' | sha256sum -c -
dpkg-deb -x /old.deb /tmp/old
/tmp/old/usr/bin/rsync --version | head -1 | grep -q 'version 3.5.1'
/source/rsync --version | head -1 | grep -q 'version 3.5.2'
for phase in before after; do
 if test "$phase" = before; then binary=/tmp/old/usr/bin/rsync; else binary=/source/rsync; fi
 for name in hashsearch-collision-skip hashsearch-dup-chain; do
  mkdir "/tmp/$phase-$name"
  set +e
  scratchdir="/tmp/$phase-$name" srcdir=/source TOOLDIR=/source RSYNC="$binary" python3 "/source/testsuite/${name}_test.py" > "/output/$phase-$name.log" 2>&1
  result=$?
  set -e
  printf '%s\n' "$result" > "/output/$phase-$name.status"
  if test "$phase" = after; then
   test "$result" = 0
   grep -q 'test passed:' "/output/$phase-$name.log"
  else
   test "$result" = 1
   grep -q 'Case 1' "/output/$phase-$name.log"
   ! grep -Eq 'PermissionError|FileNotFoundError' "/output/$phase-$name.log"
  fi
 done
done
echo RSYNC_UPSTREAM_BASELINE_AND_FIXED_COLLISION_CHECKS_PASSED
