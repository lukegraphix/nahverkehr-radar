#!/usr/bin/env bash
# Schaltet Router-Datenstand UND Haltestellenindex gemeinsam um, prüft das Ergebnis und springt bei Fehlern
# automatisch auf den vorigen Stand zurück (Entscheidung 0016).
#
#   infra/router/stand-umschalten.sh <stand>     # z. B. 20261212-gtfsde
#   infra/router/stand-umschalten.sh --zurueck   # beides auf den vorigen Stand
#
# Voraussetzungen: Stand mit infra/router/import.sh gebaut (messung.txt exit=0), Haltindex importiert
# (radar-worker halte-import), Bahnsteige übernommen. Läuft im Repo-Verzeichnis mit docker compose.
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
cd "$repo"
# Compose-Aufruf: im Repo „docker compose“; auf einem Coolify-Server z. B.
#   RADAR_COMPOSE="docker compose -f /data/coolify/applications/<id>/docker-compose.yaml -p <id>"
# (Einstellungen für den Host: infra/betrieb/host.env.example, geladen aus RADAR_HOST_ENV)
[[ -f ${RADAR_HOST_ENV:-$HOME/.config/nahverkehr-radar/host.env} ]] && . "${RADAR_HOST_ENV:-$HOME/.config/nahverkehr-radar/host.env}"
dc() { ${RADAR_COMPOSE:-docker compose} "$@"; }
RADAR_DATA=${RADAR_DATA:-$HOME/radar-data}
WARTEN_SEK=${WARTEN_SEK:-180}

psql_db() { dc exec -T db psql -U radar -d radar -tAc "$1"; }
worker_aktivieren() { dc run --rm -T worker node_modules/.bin/tsx apps/worker/src/cli.ts aktivieren "$1" >/dev/null; }
router_bereit() {
  # Echte Datenabfrage statt nur /health: ein Router ohne geladenen Stand antwortet sonst trotzdem „gesund“.
  local t0=$SECONDS
  until curl -fsS -m 5 "http://127.0.0.1:${ROUTER_HOST_PORT:-${ROUTER_DEV_PORT:-8091}}/api/v1/geocode?text=Berlin" 2>/dev/null | grep -q '"name"'; do
    (( SECONDS - t0 > WARTEN_SEK )) && return 1
    sleep 1
  done
  echo "Router bereit nach $(( SECONDS - t0 )) s"
}
pruefen() { router_bereit && python3 -I infra/router/smoke.py --base "http://127.0.0.1:${ROUTER_HOST_PORT:-${ROUTER_DEV_PORT:-8091}}" > "$RADAR_DATA/protokoll/smoke-$(date +%Y%m%dT%H%M%S).json" 2>&1; }

if [[ ${1:-} == --zurueck ]]; then
  vorher=$(basename "$(readlink "$RADAR_DATA/vorher")")
  echo "Rücksprung auf $vorher"
  infra/router/aktivieren.sh --zurueck
  worker_aktivieren "$vorher"
  dc restart router >/dev/null
  pruefen || { echo "Rücksprung: Prüfung fehlgeschlagen – bitte manuell nachsehen" >&2; exit 3; }
  dc restart api >/dev/null
  echo "Rücksprung geprüft: $vorher aktiv"
  exit 0
fi

neu=${1:?Stand-Name fehlt}
alt=$(basename "$(readlink "$RADAR_DATA/aktiv")")
[[ $neu == "$alt" ]] && { echo "$neu ist bereits aktiv"; exit 0; }
mkdir -p "$RADAR_DATA/protokoll"

# Vorbedingungen, bevor irgendetwas umgeschaltet wird
grep -q '^exit=0$' "$RADAR_DATA/snapshots/$neu/messung.txt" || { echo "Router-Stand $neu nicht erfolgreich gebaut" >&2; exit 1; }
[[ $(psql_db "SELECT count(*) FROM snapshot WHERE name = '$neu'") == 1 ]] || { echo "Haltindex $neu fehlt (radar-worker halte-import)" >&2; exit 1; }
[[ $(psql_db "SELECT count(*) > 0 FROM bahnsteig WHERE snapshot = '$neu'") == t ]] || echo "Warnung: keine Bahnsteige für $neu (Gleise aus OSM fehlen)" >&2

t0=$SECONDS
infra/router/aktivieren.sh "$neu"
worker_aktivieren "$neu"
dc restart router >/dev/null
if pruefen; then
  echo "Umgeschaltet: $alt -> $neu in $(( SECONDS - t0 )) s, Smoke-Test bestanden"
  dc restart api >/dev/null   # Haltestellen-Cache leeren
  exit 0
fi

echo "Prüfung von $neu fehlgeschlagen – springe auf $alt zurück" >&2
infra/router/aktivieren.sh --zurueck
worker_aktivieren "$alt"
dc restart router >/dev/null
WARTEN_SEK=180 router_bereit || echo "Achtung: auch $alt antwortet nicht" >&2
dc restart api >/dev/null
exit 2
