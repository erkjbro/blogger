#!/bin/sh
# Usage: migrate [all|migrate|seed|status|down]
#   all      apply schema migrations, then seed data (default)
#   migrate  apply schema migrations only
#   seed     re-apply seed data (idempotent; not version-tracked)
#   status   show migration status
#   down     roll back the most recent migration
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"

migrations() { goose -dir /db/migrations postgres "$DATABASE_URL" "$@"; }
seed() { goose -dir /db/seed -no-versioning postgres "$DATABASE_URL" up; }

case "${1:-all}" in
  all)     migrations up; seed ;;
  migrate) migrations up ;;
  seed)    seed ;;
  status)  migrations status ;;
  down)    migrations down ;;
  *) echo "unknown command: $1 (expected all|migrate|seed|status|down)" >&2; exit 2 ;;
esac
