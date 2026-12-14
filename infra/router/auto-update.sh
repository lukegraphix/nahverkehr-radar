#!/usr/bin/env bash
# Automatisches Fahrplan-Update: holt DELFI (GTFS_ORDNER + OEPNVDE_EMAIL/OEPNVDE_PASS) bzw. prüft gtfs.de, baut bei neuem Stand Router + Haltindex,
# schaltet geprüft um (automatischer Rücksprung bei Fehler) und räumt alte Stände auf.
# Gestartet täglich per systemd-Timer (radar-fahrplan-update.timer); läuft nur durch, wenn gtfs.de neuer ist.
#
#   infra/router/auto-update.sh            # normal
#   infra/router/auto-update.sh --pruefen  # nur prüfen, ob ein neuer Stand da ist (keine Änderung)
#   ERZWINGEN=1 infra/router/auto-update.sh  # auch ohne neuen Fahrplan neu bauen (z. B. nach geänderter Aufbereitung)
#
# Während des Imports ist der Router aus (RAM auf dem Entwicklungsrechner). Die App zeigt dann „Update läuft“ (Wartung, kein Fehler).
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
cd "$repo"
# Compose-Aufruf: im Repo „docker compose“; auf einem Coolify-Server z. B.
#   RADAR_COMPOSE="docker compose -f /data/coolify/applications/<id>/docker-compose.yaml -p <id>"
# (Einstellungen für den Host: infra/betrieb/host.env.example, geladen aus RADAR_HOST_ENV)
[[ -f ${RADAR_HOST_ENV:-$HOME/.config/nahverkehr-radar/host.env} ]] && . "${RADAR_HOST_ENV:-$HOME/.config/nahverkehr-radar/host.env}"
# Für Kindprozesse (DELFI-Abruf) sichtbar machen, auch wenn host.env sie ohne „export“ setzt
export OEPNVDE_EMAIL="${OEPNVDE_EMAIL:-}" OEPNVDE_PASS="${OEPNVDE_PASS:-}"
dc() { ${RADAR_COMPOSE:-docker compose} "$@"; }
RADAR_DATA=${RADAR_DATA:-$HOME/radar-data}
QUELLE=${GTFS_QUELLE:-https://download.gtfs.de/germany/free/latest.zip}
log_dir=$RADAR_DATA/protokoll
mkdir -p "$log_dir"
exec 9>"$log_dir/auto-update.lock"
flock -n 9 || { echo "Update läuft bereits"; exit 0; }

log() { echo "$(date '+%F %T') $*"; }
psql_db() { dc exec -T db psql -U radar -d radar -v ON_ERROR_STOP=1 -tAc "$1"; }
wartung_an() { psql_db "INSERT INTO betrieb (schluessel, wert, um) VALUES ('wartung', jsonb_build_object('grund', 'fahrplan-update', 'bis', (now() + interval '$1 minutes')::text), now()) ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, um = now()" >/dev/null; }
wartung_aus() { psql_db "DELETE FROM betrieb WHERE schluessel = 'wartung'" >/dev/null || true; }
ergebnis() { psql_db "INSERT INTO betrieb (schluessel, wert, um) VALUES ('letztes_update', jsonb_build_object('ergebnis', '$1', 'stand', '$2', 'text', '$3'), now()) ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, um = now()" >/dev/null || true; }

# 1) Ist die Quelle neuer als der aktive Stand?
#    GTFS_ORDNER gesetzt: DELFI-Datei aus einem Ordner (z. B. von Hand abgelegt oder vom DELFI-Abruf geladen),
#    sonst Download von GTFS_QUELLE (bisher gtfs.de).
aktiv=$(basename "$(readlink "$RADAR_DATA/aktiv")")
aktiv_zip=$(readlink -f "$RADAR_DATA/snapshots/$aktiv/gtfs.zip")
if [[ -n ${GTFS_ORDNER:-} && -n ${OEPNVDE_EMAIL:-} && -n ${OEPNVDE_PASS:-} ]]; then
  # Neueste DELFI-Datei mit dem Betreiberkonto holen; ältere Dateien im Ordner entfernen
  mkdir -p "$GTFS_ORDNER"
  for art in gtfs zhv; do
    python3 -I infra/delfi/abruf.py "$art" "$GTFS_ORDNER" | sed "s/^/$(date '+%F %T') DELFI-Abruf $art: /" || log "DELFI-Abruf $art fehlgeschlagen – nehme die vorhandene Datei"
  done
  ls -1t "$GTFS_ORDNER"/*fahrplaene_gesamtdeutschland_gtfs*.zip 2>/dev/null | tail -n +2 | xargs -r rm -f
  ls -1t "$GTFS_ORDNER"/*zHV_gesamt.zip 2>/dev/null | tail -n +2 | xargs -r rm -f
fi
if [[ -n ${GTFS_ORDNER:-} ]]; then
  ordner_zip=$(ls -1t "$GTFS_ORDNER"/*fahrplaene_gesamtdeutschland_gtfs*.zip 2>/dev/null | head -1 || true)
  [[ -n $ordner_zip ]] || { log "DELFI: keine GTFS-ZIP in $GTFS_ORDNER – Abbruch"; exit 1; }
  # Datum aus dem Dateinamen (JJJJMMTT_…), sonst Änderungszeit der Datei
  name_datum=$(basename "$ordner_zip" | grep -oE '^[0-9]{8}' || true)
  lm=$( [[ -n $name_datum ]] && date -d "$name_datum" -R || date -r "$ordner_zip" -R )
  quelle_name=DELFI; suffix=delfi; zip_name=delfi-gtfs
else
  lm=$(curl -sSfIL --max-time 60 "$QUELLE" | tr -d '\r' | awk -F': ' 'tolower($1)=="last-modified"{v=$2} END{print v}')
  [[ -n $lm ]] || { log "gtfs.de: kein Last-Modified – Abbruch"; exit 1; }
  quelle_name=gtfs.de; suffix=gtfsde; zip_name=gtfs-de-full
fi
neu_ts=$(date -d "$lm" +%s)
alt_ts=$(stat -c %Y "$aktiv_zip")
log "$quelle_name Stand $(date -d "$lm" '+%F %T'), aktiv $aktiv (Feed $(date -d "@$alt_ts" '+%F %T'))"
if (( neu_ts <= alt_ts )) && [[ -z ${ERZWINGEN:-} ]]; then log "kein neuer Fahrplan"; exit 0; fi
[[ ${1:-} == --pruefen ]] && { log "neuer Fahrplan verfügbar"; exit 0; }

datum=$(date -d "$lm" +%Y%m%d)
stand="${datum}-${suffix}"
for x in b c d e f; do [[ $stand == "$aktiv" || -e $RADAR_DATA/snapshots/$stand ]] || break; stand="${datum}${x}-${suffix}"; done
zip="$RADAR_DATA/downloads/$zip_name-$datum.zip"
osm=$(readlink -f "$RADAR_DATA/snapshots/$aktiv/germany.osm.pbf")
t_start=$SECONDS

# Platz prüfen: neuer Stand + Download + Reserve. Nötig ist die Größe des aktiven Stands plus 15 GB (mindestens 35 GB);
# seit alle Linienverläufe aus OSM kommen, sind es ~35 GB je Stand. Reicht der Platz nicht, zuerst die alten
# Stände (alles außer dem aktiven) löschen. Der aktive Stand bleibt immer; schlägt das Umschalten fehl,
# springt stand-umschalten.sh auf ihn zurück.
aktiv_gb=$(du -s -BG "$(readlink -f "$RADAR_DATA/aktiv")" 2>/dev/null | cut -f1 | tr -dc 0-9)
MIN_FREI_GB=${MIN_FREI_GB:-$(( ${aktiv_gb:-20} + 15 > 35 ? ${aktiv_gb:-20} + 15 : 35 ))}
frei_gb=$(df -BG --output=avail "$RADAR_DATA" | tail -1 | tr -dc 0-9)
log "Platz: ${frei_gb} GB frei, nötig ${MIN_FREI_GB} GB (aktiver Stand ${aktiv_gb:-?} GB)"
if (( frei_gb < MIN_FREI_GB )); then
  for d in "$RADAR_DATA"/snapshots/*/; do
    n="snapshots/$(basename "$d")"
    [[ $n == "$(readlink "$RADAR_DATA/aktiv")" ]] && continue
    log "zu wenig Platz (${frei_gb} GB) – entferne zuerst den alten Stand $n"; rm -rf "$d"
  done
  frei_gb=$(df -BG --output=avail "$RADAR_DATA" | tail -1 | tr -dc 0-9)
fi
if (( frei_gb < MIN_FREI_GB )); then
  log "zu wenig Platz: ${frei_gb} GB frei, nötig ${MIN_FREI_GB} GB – Abbruch"
  ergebnis fehler "$stand" "Zu wenig Speicherplatz für den neuen Stand"; exit 1
fi

# 2) Download bzw. Übernahme aus dem Ordner (geprüft)
if [[ -n ${GTFS_ORDNER:-} ]]; then
  log "Übernahme $(basename "$ordner_zip") -> $zip"
  cp --reflink=auto "$ordner_zip" "$zip.teil"; touch -d "$lm" "$zip.teil"
else
  log "Download -> $zip"
  curl -sS --fail -L -R --max-time 1800 -o "$zip.teil" "$QUELLE"
fi
unzip -tq "$zip.teil" >/dev/null || { rm -f "$zip.teil"; log "ZIP defekt – Abbruch"; ergebnis fehler "$stand" "Download defekt"; exit 1; }
mv "$zip.teil" "$zip"

# 3) Router-Stand bauen (Router aus wegen RAM; App zeigt „Update läuft“)
wartung_an 30
trap 'log "Fehler – Router wieder starten"; dc start router >/dev/null 2>&1 || true; wartung_aus' ERR
dc stop router >/dev/null
log "Import $stand (Basis $aktiv)"
zhv_zip=$( [[ -n ${GTFS_ORDNER:-} ]] && ls -1t "$GTFS_ORDNER"/*zHV_gesamt.zip 2>/dev/null | head -1 || true )
[[ -n ${GTFS_ORDNER:-} && -z $zhv_zip ]] && { log "DELFI: keine zHV-Datei in $GTFS_ORDNER – Abbruch (ohne Hierarchie nicht nutzbar)"; dc start router >/dev/null; wartung_aus; exit 1; }
if ! ZHV_ZIP=$zhv_zip BASIS=$aktiv bash infra/router/import.sh "$stand" "$osm" "$zip" > "$log_dir/import-$stand.log" 2>&1; then
  log "Import fehlgeschlagen (siehe import-$stand.log) – alter Stand bleibt aktiv"
  rm -rf "$RADAR_DATA/snapshots/$stand"
  dc start router >/dev/null; wartung_aus; ergebnis fehler "$stand" "Import fehlgeschlagen"; exit 1
fi
log "Router-Import fertig nach $(( SECONDS - t_start )) s"

# 4) Haltestellenindex + Bahnsteige (OSM unverändert -> vom aktiven Stand übernehmen)
S=$RADAR_DATA/snapshots/$stand
# im Worker-Image und Compose-Netz: braucht weder Host-Node noch einen DB-Port auf dem Host
dc run --rm -T -v "$S:$S:ro" -v "$RADAR_DATA/downloads:$RADAR_DATA/downloads:ro" worker \
  node --max-old-space-size=6144 node_modules/.bin/tsx apps/worker/src/cli.ts halte-import "$stand" "$S/gtfs.zip" --profil "$S/gtfs-profil.json" --quelle "$( [[ $suffix == delfi ]] && echo "DELFI e.V. (opendata-oepnv.de)" || echo "gtfs.de de_full")" \
  > "$log_dir/halte-$stand.log" 2>&1
psql_db "INSERT INTO bahnsteig (snapshot, osm_id, ref, name, geom) SELECT '$stand', osm_id, ref, name, geom FROM bahnsteig WHERE snapshot = '$aktiv' ON CONFLICT DO NOTHING" >/dev/null
log "Haltindex fertig nach $(( SECONDS - t_start )) s"

# 5) Geprüft umschalten (bei Fehler automatisch zurück)
trap - ERR
if infra/router/stand-umschalten.sh "$stand" >> "$log_dir/auto-update-$stand.log" 2>&1; then
  wartung_aus
  log "Aktiv: $stand, gesamt $(( SECONDS - t_start )) s"
  ergebnis ok "$stand" "Fahrplan aktualisiert in $(( SECONDS - t_start )) s"
else
  wartung_aus
  log "Umschalten fehlgeschlagen – $aktiv bleibt aktiv (siehe auto-update-$stand.log)"
  ergebnis fehler "$stand" "Prüfung nach dem Umschalten fehlgeschlagen, Rücksprung"
  exit 1
fi

# 6) Aufräumen: nur aktiv + vorher behalten (Platte), alte Downloads und DB-Stände entfernen
behalten=("$(readlink "$RADAR_DATA/aktiv")" "$(readlink "$RADAR_DATA/vorher")")
for d in "$RADAR_DATA"/snapshots/*/; do
  n="snapshots/$(basename "$d")"
  [[ " ${behalten[*]} " == *" $n "* ]] || { log "entferne $n"; rm -rf "$d"; }
done
for z in "$RADAR_DATA"/downloads/gtfs-de-full-*.zip "$RADAR_DATA"/downloads/delfi-gtfs-*.zip; do
  [[ -e $z ]] || continue
  benutzt=0
  for b in "${behalten[@]}"; do [[ $(readlink -f "$RADAR_DATA/$b/gtfs.zip") == "$z" ]] && benutzt=1; done
  (( benutzt )) || { log "entferne $(basename "$z")"; rm -f "$z"; }
done
dc run --rm -T worker node_modules/.bin/tsx apps/worker/src/cli.ts aufraeumen 2>/dev/null | tail -1 || true
# 7) Identische Kartendaten (Wegenetz, Kacheln) zwischen aktivem und vorherigem Stand teilen
log "$(RADAR_DATA=$RADAR_DATA "$(dirname "$0")/kartendaten-teilen.sh" 2>&1 | tail -1)" || true
log "Platte frei: $(df -h "$RADAR_DATA" | awk 'NR==2{print $4}')"
