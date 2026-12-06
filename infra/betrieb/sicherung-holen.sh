#!/usr/bin/env bash
# Kopie der Datenbanksicherungen an einem zweiten Ort: holt neue Dumps aus dem backup-Container eines Servers
# per ssh (nur docker-Rechte nötig, kein root), prüft sie und hält sie lokal SICHERUNG_TAGE Tage.
#
#   infra/betrieb/sicherung-holen.sh                 # Werte aus der Einstellungsdatei (siehe unten)
#
# Einstellungen: ${SICHERUNG_ENV:-~/.config/nahverkehr-radar/sicherung.env}
#   SICHERUNG_SSH=benutzer@server          # ssh-Ziel (oder Host-Eintrag aus ~/.ssh/config)
#   SICHERUNG_CONTAINER=backup-<id>         # Name (Anfang) des backup-Containers auf dem Server
#   SICHERUNG_ZIEL=$HOME/radar-sicherungen  # lokaler Ordner
#   SICHERUNG_TAGE=30                       # lokale Aufbewahrung
# Zeitplan: infra/betrieb/systemd/radar-sicherung-holen.{service,timer} (Benutzer-Units).
set -euo pipefail
[[ -f ${SICHERUNG_ENV:-$HOME/.config/nahverkehr-radar/sicherung.env} ]] && . "${SICHERUNG_ENV:-$HOME/.config/nahverkehr-radar/sicherung.env}"
ssh_ziel=${SICHERUNG_SSH:?SICHERUNG_SSH fehlt}
c=${SICHERUNG_CONTAINER:?SICHERUNG_CONTAINER fehlt}
ziel=${SICHERUNG_ZIEL:-$HOME/radar-sicherungen}
tage=${SICHERUNG_TAGE:-30}
[[ $c =~ ^[A-Za-z0-9_.-]+$ ]] || { echo "SICHERUNG_CONTAINER ungültig" >&2; exit 1; }
mkdir -p "$ziel"; chmod 700 "$ziel"
log() { echo "$(date '+%F %T') $*"; }
# Befehl im Container; ssh reicht ihn an die Shell des Servers weiter
dx() { ssh -o BatchMode=yes "$ssh_ziel" "docker exec \$(docker ps -q --filter name=^$c | head -1) $*"; }

neu=0
for f in $(dx ls /backups | grep -E '^radar-[0-9]{8}-[0-9]{6}\.dump$'); do
  [[ -s $ziel/$f ]] && continue
  dx cat "/backups/$f" > "$ziel/$f.teil"
  soll=$(dx sha256sum "/backups/$f" | cut -d' ' -f1)
  ist=$(sha256sum "$ziel/$f.teil" | cut -d' ' -f1)
  [[ $soll == "$ist" ]] || { rm -f "$ziel/$f.teil"; log "Prüfsumme falsch: $f"; exit 1; }
  mv "$ziel/$f.teil" "$ziel/$f"; chmod 600 "$ziel/$f"; neu=$((neu + 1))
  log "geholt: $f ($(du -h "$ziel/$f" | cut -f1))"
done
find "$ziel" -maxdepth 1 -name 'radar-*.dump' -mtime "+$tage" -print -delete | sed 's/^/entfernt: /'
letzte=$(ls -1 "$ziel"/radar-*.dump 2>/dev/null | tail -1)
[[ -n $letzte ]] || { log "keine Sicherung vorhanden"; exit 1; }
alter_h=$(( ($(date +%s) - $(date -d "$(basename "$letzte" | sed -E 's/radar-([0-9]{8})-([0-9]{2})([0-9]{2}).*/\1 \2:\3/')" +%s)) / 3600 ))
log "$neu neu, $(ls -1 "$ziel"/radar-*.dump | wc -l) lokal, jüngste $alter_h h alt"
(( alter_h <= 48 )) || { log "WARNUNG: jüngste Sicherung älter als 48 h"; exit 2; }
