#!/usr/bin/env bash
# Führt Node/npm im Container aus (auf dem Entwicklungsrechner ist kein Host-Node installiert).
#   scripts/node.sh npm install
#   scripts/node.sh npm test
# Netzwerk "host", damit Tests den lokalen Router (127.0.0.1:8091) und die DB erreichen.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
docker volume create radar-npm-cache >/dev/null
tty=(); [[ -t 0 && -t 1 ]] && tty=(-it)
exec docker run --rm "${tty[@]}" --network host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/npm-cache -e npm_config_update_notifier=false \
  ${NODE_ENV_FILE:+--env-file "$NODE_ENV_FILE"} \
  -v radar-npm-cache:/npm-cache -v "$repo":/w -w /w node:24-bookworm-slim "$@"
