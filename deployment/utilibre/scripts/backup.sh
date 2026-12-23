#!/bin/sh
set -eu
umask 077

# Publication only. Keep the legacy spelling as a safe compatibility option.
case "${1:-}" in
  '') [ "$#" -eq 0 ] || exit 2 ;;
  --no-prune) [ "$#" -eq 1 ] || exit 2 ;;
  *) echo "Usage: $0 [--no-prune]" >&2; exit 2 ;;
esac

root_dir=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
set -a
# shellcheck disable=SC1091
. "$root_dir/.env"
set +a
# Do not inherit archive features or filters from an interactive environment.
unset TAR_OPTIONS
backup_root="$root_dir/data/backups"
python3 "$root_dir/scripts/check-backup-input.py" directory "$backup_root"
exec 8<"$backup_root"
flock -sn 8 || { echo "Recovery inventory busy" >&2; exit 1; }
exec 9>>"$backup_root/.backup.lock"
flock -n 9 || { echo "Backup in progress" >&2; exit 1; }
timestamp=$(date -u +%Y%m%d-%H%M%S)
final_dir="$backup_root/daily-$timestamp"
[ ! -e "$final_dir" ] && [ ! -L "$final_dir" ] || exit 1
incomplete_dir=$(mktemp -d "$backup_root/.incomplete-$timestamp.XXXXXX")
log_file="$incomplete_dir/backup.log"

cleanup() {
  status=$?
  if [ "$status" -ne 0 ] && [ -d "$incomplete_dir" ]; then
    if [ -f "$log_file" ]; then
      cp "$log_file" "$backup_root/failed-$timestamp.log"
      chmod 0600 "$backup_root/failed-$timestamp.log"
    fi
    rm -rf -- "$incomplete_dir"
  elif [ "$status" -ne 0 ] && [ -f "$final_dir/backup.log" ]; then
    cp "$final_dir/backup.log" "$backup_root/failed-$timestamp.log"
    chmod 0600 "$backup_root/failed-$timestamp.log"
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

cd "$root_dir"
exec 3>&1
exec >"$log_file" 2>&1
echo "Backup started: $(date -u --iso-8601=seconds)"

mkdir -p "$incomplete_dir/postgres" "$incomplete_dir/files"
docker compose exec -T postgres pg_dump -U postgres -Fc freshrss > "$incomplete_dir/postgres/freshrss.dump"

tar --no-acls -C "$root_dir" -czf "$incomplete_dir/files/configuration.tar.gz" \
  compose.yaml .env .env.example README.md SOURCE_MANIFEST.md config scripts system systemd edge docs secrets
tar --no-acls -C "$root_dir/data" -czf "$incomplete_dir/files/freshrss-data.tar.gz" freshrss
# PrivateBin's expiring ciphertext is deliberately not a recovery asset.
# Its configuration is included above; never archive its data directory.

(cd "$incomplete_dir" && find postgres files -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)
echo "Backup completed: $(date -u --iso-8601=seconds)"
mv -Tn "$incomplete_dir" "$final_dir"
[ ! -d "$incomplete_dir" ] || exit 1
incomplete_dir=

if [ "$(date -u +%u)" -eq 7 ]; then
  incomplete_dir=$(mktemp -d "$backup_root/.incomplete-weekly.XXXXXX")
  cp -al "$final_dir/." "$incomplete_dir"
  mv -Tn "$incomplete_dir" "$backup_root/weekly-$timestamp"
  [ ! -d "$incomplete_dir" ] || exit 1
  incomplete_dir=''
fi

trap - EXIT HUP INT TERM
printf '%s\n' "$final_dir" >&3
