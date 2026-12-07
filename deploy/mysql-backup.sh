#!/usr/bin/env bash
# Back up the MySQL database to a compressed, verified .sql.gz file and delete old backups.
#
#   deploy/mysql-backup.sh [backup-dir]        on the server, from the repo folder (uses the mysql container)
#   LOCAL=1 deploy/mysql-backup.sh ./backups   against a MySQL on this machine (mysqldump on PATH, MYSQL_PWD set)
#
# Settings (environment): KEEP_DAYS (default 14), MYSQL_DATABASE (default orgportal),
# LOCAL=1 mode only: MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PWD.
#
# How the dump stays consistent without stopping the app:
#   --single-transaction  one REPEATABLE READ snapshot for the whole dump: every table is read as it was at the
#                         same instant, while the app keeps reading and writing (InnoDB only, no table locks).
#   --quick               stream rows one by one instead of loading each table into memory.
#   --routines --triggers include stored functions/procedures and triggers (tables alone are not the schema).
# The file never contains CREATE DATABASE / USE, so it can be restored into any database name
# (mysql-restore-test.sh relies on that).
set -euo pipefail # pipefail: if mysqldump fails, the whole pipe fails, instead of gzip "succeeding" on half a dump

DIR=${1:-$HOME/backups/mysql}
KEEP_DAYS=${KEEP_DAYS:-14}
DB=${MYSQL_DATABASE:-orgportal}

dump() {
  if [ "${LOCAL:-0}" = 1 ]; then
    mysqldump -h "${MYSQL_HOST:-127.0.0.1}" -P "${MYSQL_PORT:-3306}" -u "${MYSQL_USER:-root}" "$@"
  else
    # The password is read inside the container from its own environment: it never appears on this host's
    # command line (visible to every user via ps) or in shell history.
    docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot "$@"' sh "$@"
  fi
}

mkdir -p "$DIR"
out="$DIR/$DB-$(date -u +%Y%m%d-%H%M%S).sql.gz"
tmp="$out.partial"
trap 'rm -f "$tmp"' EXIT # a failed or interrupted run leaves no half-written file behind

echo "Dumping $DB ..."
dump --single-transaction --quick --routines --triggers --no-tablespaces --set-gtid-purged=OFF "$DB" | gzip -6 >"$tmp"

# Verify before keeping it: the gzip is intact, and mysqldump wrote its last line (it only does on success).
gzip -t "$tmp"
gzip -dc "$tmp" | tail -n 1 | grep -q "^-- Dump completed" || { echo "Backup is incomplete" >&2; exit 1; }
mv "$tmp" "$out" # rename is atomic: a backup file either exists complete or not at all

echo "Saved $out ($(du -h "$out" | cut -f1))"

# Retention: delete backups older than KEEP_DAYS days. Only files named like ours, only in this folder.
find "$DIR" -maxdepth 1 -name "$DB-*.sql.gz" -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/Deleted old backup /'
