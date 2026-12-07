#!/usr/bin/env bash
# Prove a backup can actually be restored: load it into a throwaway database, compare it with the live one,
# then drop the copy. A backup that was never test-restored is only a hope.
#
#   deploy/mysql-restore-test.sh [backup.sql.gz]          on the server (default: newest file in ~/backups/mysql)
#   LOCAL=1 deploy/mysql-restore-test.sh ./backups/x.gz   against a MySQL on this machine (mysql on PATH, MYSQL_PWD set)
#
# The live database is only read. Row counts can differ slightly if users signed up after the backup was taken;
# the migration list must match exactly unless a migration ran since.
set -euo pipefail

DB=${MYSQL_DATABASE:-orgportal}
TEST_DB="${DB}_restore_test"
FILE=${1:-$(ls -1t "${BACKUP_DIR:-$HOME/backups/mysql}"/"$DB"-*.sql.gz 2>/dev/null | head -n 1)}
[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "No backup file found (pass one as the first argument)" >&2; exit 1; }

sql() {
  if [ "${LOCAL:-0}" = 1 ]; then
    mysql -h "${MYSQL_HOST:-127.0.0.1}" -P "${MYSQL_PORT:-3306}" -u "${MYSQL_USER:-root}" "$@"
  else
    docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"' sh "$@"
  fi
}

trap 'sql -e "DROP DATABASE IF EXISTS \`$TEST_DB\`"' EXIT # always clean up, also when a step fails

echo "Restoring $FILE into $TEST_DB ..."
sql -e "DROP DATABASE IF EXISTS \`$TEST_DB\`; CREATE DATABASE \`$TEST_DB\`"
start=$(date +%s)
gzip -dc "$FILE" | sql "$TEST_DB"
echo "Restored in $(($(date +%s) - start)) s"

count() { sql -N -B -e "SELECT COUNT(*) FROM \`$1\`.\`$2\`"; }
status=0
printf '%-22s %12s %12s\n' table backup live
for t in schema_migrations orgs users courses sessions registration_reports; do
  b=$(count "$TEST_DB" "$t"); l=$(count "$DB" "$t")
  printf '%-22s %12s %12s\n' "$t" "$b" "$l"
done

# Same migrations applied = same schema version. Anything else means the restore is not what we think it is.
applied() { sql -N -B -e "SELECT GROUP_CONCAT(version ORDER BY version) FROM \`$1\`.schema_migrations"; }
if [ "$(applied "$TEST_DB")" = "$(applied "$DB")" ]; then
  echo "Migrations match: $(applied "$TEST_DB" | tr ',' ' ' | wc -w) applied"
else
  echo "Migrations DIFFER between backup and live" >&2
  status=1
fi
[ "$(count "$TEST_DB" orgs)" -gt 0 ] || { echo "Backup has no organizations" >&2; status=1; }

[ $status -eq 0 ] && echo "Restore test PASSED" || echo "Restore test FAILED" >&2
exit $status
