#!/usr/bin/env bash
# Tägliche Sicherung der Datenbank nach /backups (pg_dump -Fc), alte Dateien nach BACKUP_TAGE Tagen löschen.
# Einmalig sofort sichern:  docker compose run --rm backup --jetzt
# Wiederherstellen (in eine LEERE, getrennte Instanz testen): docs/betrieb.md, Abschnitt „Sicherung und Wiederherstellung“.
set -euo pipefail
UHRZEIT=${BACKUP_UHRZEIT:-02:30}
TAGE=${BACKUP_TAGE:-14}

sichern() {
  local ts datei
  ts=$(date +%Y%m%d-%H%M%S)
  datei=/backups/radar-$ts.dump
  pg_dump -Fc --no-owner -f "$datei.teil"
  pg_restore --list "$datei.teil" >/dev/null   # lesbar?
  mv "$datei.teil" "$datei"
  find /backups -maxdepth 1 -name 'radar-*.dump' -mtime +"$TAGE" -delete
  find /backups -maxdepth 1 -name '*.teil' -mmin +600 -delete
  echo "$(date '+%F %T') Sicherung $datei ($(du -h "$datei" | cut -f1))"
}

if [[ ${1:-} == --jetzt ]]; then sichern; exit 0; fi
echo "Sicherung täglich um $UHRZEIT, Aufbewahrung $TAGE Tage"
while :; do
  jetzt=$(date +%s); ziel=$(date -d "today $UHRZEIT" +%s)
  (( ziel <= jetzt )) && ziel=$(date -d "tomorrow $UHRZEIT" +%s)
  sleep $(( ziel - jetzt ))
  sichern || echo "$(date '+%F %T') Sicherung fehlgeschlagen" >&2
done
