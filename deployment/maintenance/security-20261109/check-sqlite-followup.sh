#!/bin/sh
# Isolated candidate test only; no packages installed and no user data mounted.
set -eu
test -f /.dockerenv
test "$(id -u)" = 65534
case "$1" in bookworm|trixie) suite=$1;; *) exit 2;; esac
cd /work
cp -a /source baseline
chmod -R u+w baseline
cd baseline
./configure --enable-fts5 --enable-session > /output/configure.log 2>&1
make -j1 sqlite3.c > /output/amalgamation.log 2>&1
for phase in before after; do
 if test "$phase" = after; then
  patch --batch --fuzz=0 -p1 -i /recipe/sqlite-session-$suite.patch > /output/session-patch.log
  if test "$suite" = trixie; then patch --batch --fuzz=0 -p1 -i /recipe/sqlite-secure-delete-trixie.patch > /output/fts-patch.log; fi
  make -j1 sqlite3.c > /output/after-amalgamation.log 2>&1
 fi
 for name in session secure-delete; do
  if test "$suite" = bookworm && test "$name" = secure-delete; then continue; fi
  cc -g -O1 -fsanitize=address,undefined -fno-sanitize-recover=all -DSQLITE_ENABLE_FTS5 -DSQLITE_ENABLE_SESSION -DSQLITE_ENABLE_PREUPDATE_HOOK -I. sqlite3.c /recipe/sqlite-$name-native.c -lm -ldl -lpthread -o /output/$phase-$name > /output/$phase-$name-build.log 2>&1
  data=/recipe/sqlite-session-corrupt.bin
  if test "$name" = secure-delete; then data=/recipe/sqlite-secure-delete-corrupt.db; fi
  set +e
  ASAN_OPTIONS=detect_leaks=0:abort_on_error=1 UBSAN_OPTIONS=halt_on_error=1 /output/$phase-$name "$data" > /output/$phase-$name.log 2>&1
  status=$?
  set -e
  printf '%s\n' "$status" > /output/$phase-$name.status
  if test "$phase" = before; then test "$status" != 0; if test "$name" = session; then grep -q 'heap-buffer-overflow' /output/$phase-$name.log; else grep -Eq 'heap-buffer-overflow|signed integer overflow' /output/$phase-$name.log; fi; else test "$status" = 0; fi
 done
done
echo SQLITE_FOLLOWUP_SANITIZERS_PASSED
