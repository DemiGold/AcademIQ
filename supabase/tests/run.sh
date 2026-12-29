#!/usr/bin/env bash
# Builds the database from the migrations in a throwaway container and runs every test.
# Needs Docker. Touches nothing outside the container.
set -euo pipefail
cd "$(dirname "$0")/.."
name="academiq-db-test-$$"
docker run -d --rm --name "$name" --network none -e POSTGRES_HOST_AUTH_METHOD=trust -v "$PWD:/db:ro" postgres:17 -c fsync=off >/dev/null
trap 'docker rm -f "$name" >/dev/null' EXIT
for _ in $(seq 60); do docker exec "$name" psql -U postgres -h 127.0.0.1 -qc 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
psql() { docker exec -i "$name" psql -U postgres -qAt -v ON_ERROR_STOP=1 "$@"; }
psql -f /db/tests/local_setup.sql
for f in migrations/*.sql; do echo "apply $(basename "$f")"; psql -1 -f "/db/$f"; done
for f in tests/*_test.sql; do echo "test  $(basename "$f")"; psql -f "/db/$f" 2>&1 | sed -n 's/.*NOTICE:  \(ok: .*\)/  \1/p;/ERROR/p;/CONTEXT/p'; test "${PIPESTATUS[0]}" -eq 0; done
echo "All database tests passed."
