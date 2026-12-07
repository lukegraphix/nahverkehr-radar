#!/usr/bin/env bash
# Ersatz für "docker compose" ohne lesbare Compose-Datei (Coolify legt sie nur für root ab). Unterstützt nur die Befehle
# der Update-Skripte (stop/start/restart, exec, run, ps) über die Compose-Labels der laufenden Container.
# Damit läuft infra/router/auto-update.sh als Benutzer in der docker-Gruppe ohne sudo (0054):
#   RADAR_PROJEKT=<app-uuid> RADAR_DATA=/srv/radar-data RADAR_COMPOSE=infra/betrieb/compose-ohne-datei.sh \
#     ROUTER_HOST_PORT=8091 [ERZWINGEN=1] infra/router/auto-update.sh
set -uo pipefail
P=${RADAR_PROJEKT:?RADAR_PROJEKT (Compose-Projektname, bei Coolify die App-UUID) fehlt}
c() { docker ps -a --filter "label=com.docker.compose.project=$P" --filter "label=com.docker.compose.service=$1" --format '{{.Names}}' | head -1; }
cmd=$1; shift
case $cmd in
  stop|start|restart) exec docker "$cmd" "$(c "$1")" ;;
  exec)
    args=(); while [[ $1 == -* ]]; do [[ $1 == -T ]] || args+=("$1"); shift; done
    svc=$1; shift; exec docker exec -i "${args[@]}" "$(c "$svc")" "$@" ;;
  run)
    vols=(); while [[ $1 == -* ]]; do case $1 in -v) vols+=(-v "$2"); shift 2 ;; *) shift ;; esac; done
    svc=$1; shift; w=$(c "$svc")
    img=$(docker inspect -f '{{.Config.Image}}' "$w"); wd=$(docker inspect -f '{{.Config.WorkingDir}}' "$w")
    net=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$w" | awk '{print $1}')
    envf=$(mktemp); chmod 600 "$envf"; docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$w" | grep -v '^$' > "$envf"
    docker run --rm -i --network "$net" --env-file "$envf" -w "$wd" "${vols[@]}" "$img" "$@"; rc=$?; rm -f "$envf"; exit $rc ;;
  ps) exec docker ps --filter "label=com.docker.compose.project=$P" ;;
  *) echo "radar-dc: nicht unterstützt: $cmd" >&2; exit 2 ;;
esac
