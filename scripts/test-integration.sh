#!/usr/bin/env bash
# Integrationstests: legt in der laufenden Dev-DB eine getrennte Testdatenbank an und
# führt alle Tests mit Router (127.0.0.1:8091) und Test-DB aus. Arbeitsdaten bleiben unberührt.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
docker compose exec -T db psql -U radar -d radar -qtc "SELECT 1 FROM pg_database WHERE datname='radar_test'" | grep -q 1 \
  || docker compose exec -T db psql -U radar -d radar -qc "CREATE DATABASE radar_test"
env_file=$(mktemp); trap 'rm -f "$env_file"' EXIT
printf 'RADAR_TEST_DATABASE_URL=postgres://radar:%s@127.0.0.1:%s/radar_test\nRADAR_ROUTER_URL=http://127.0.0.1:%s\nRADAR_INTEGRATION=1\n' \
  "$POSTGRES_PASSWORD" "${DB_DEV_PORT:-5433}" "${ROUTER_HOST_PORT:-${ROUTER_DEV_PORT:-8091}}" > "$env_file"
# Integrationstests teilen eine Datenbank: Dateien nacheinander ausführen
NODE_ENV_FILE=$env_file exec scripts/node.sh npx vitest run --no-file-parallelism "$@"
