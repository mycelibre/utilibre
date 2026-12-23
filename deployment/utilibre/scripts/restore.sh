#!/bin/sh
set -eu
umask 077
# Core archives preserve native modes/owners, not extended ACLs. Do not let
# inherited flags silently change extraction or activate additional features.
unset TAR_OPTIONS

usage() {
  echo "Usage: $0 BACKUP_DIR TARGET (--rehearsal|--live)" >&2
  echo "Targets: freshrss freshrss-files (PrivateBin content is intentionally not restored)" >&2
  exit 2
}

[ "$#" -eq 3 ] || usage
backup_dir=$1
target=$2
mode=$3
if [ "$target" = privatebin ]; then
  echo "PrivateBin content is temporary: restore configuration only, never resurrect expired pastes from historical backups." >&2
  exit 2
fi
[ "$mode" = --rehearsal ] || [ "$mode" = --live ] || usage
[ -d "$backup_dir" ] || { echo "Backup directory not found" >&2; exit 1; }
root_dir=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
python3 "$root_dir/scripts/check-backup-input.py" snapshot "$backup_dir"
backup_dir=$(CDPATH='' cd -- "$backup_dir" && pwd)
cd "$root_dir"
if [ "$mode" = --live ]; then
  [ "$target" = freshrss ] || usage
  python3 scripts/check-backup-input.py directory "$root_dir/data"
  exec 8<"$root_dir/data/backups"
  flock -xn 8 || exit 1
fi
python3 -IB scripts/recover.py "$backup_dir" "$target" "$mode"
[ "$mode" = --live ] || echo "Restore rehearsal succeeded for $target"
