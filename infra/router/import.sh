#!/usr/bin/env bash
# Baut einen MOTIS-Datenstand und misst Dauer, Spitzen-RAM und Plattenbedarf.
#
#   infra/router/import.sh <stand-name> <osm.pbf> <gtfs.zip>
#
# Umgebung:
#   RADAR_DATA       Wurzel der Datenstände (Standard: ~/radar-data)
#   MOTIS_DIR        entpacktes MOTIS-Release (Standard: $RADAR_DATA/motis/v2.11.4)
#   IMPORT_MEM_MAX   harte RAM-Grenze für den Import (Standard: 11G), schützt andere Dienste auf dem Host
#   BASIS            optional: vorhandener Stand, dessen data/ vorher KOPIERT wird (keine Hardlinks – MOTIS schreibt
#                    Dateien neu und würde sonst den aktiven Stand verändern). MOTIS überspringt dann Schritte,
#                    deren Eingaben (Hash in data/meta) unverändert sind, z. B. OSM, Straßenrouting, Kacheln.
#   ZHV_ZIP          optional (DELFI direkt, 0065): zHV-Datei. Dann wird die Haltestellen-Hierarchie ergänzt, und der
#                    Router berechnet Bahnverläufe weiter aus OSM-Gleisen, Busse nutzen die Verläufe aus dem Feed.
#
# Ergebnis: $RADAR_DATA/snapshots/<stand-name>/ mit data/, gtfs.zip (Steige korrigiert, 0054), import.log, messung.txt
# Der Stand wird NICHT aktiviert; das macht infra/router/aktivieren.sh nach der Prüfung.
set -euo pipefail

name=${1:?Stand-Name fehlt}
osm=$(realpath "${2:?OSM-Datei fehlt}")
gtfs=$(realpath "${3:?GTFS-Datei fehlt}")
RADAR_DATA=${RADAR_DATA:-$HOME/radar-data}
MOTIS_DIR=${MOTIS_DIR:-$RADAR_DATA/motis/v2.11.4}
IMPORT_MEM_MAX=${IMPORT_MEM_MAX:-11G}
repo=$(cd "$(dirname "$0")/../.." && pwd)

ziel=$RADAR_DATA/snapshots/$name
if [[ -e $ziel/data ]]; then echo "Stand $name existiert bereits" >&2; exit 1; fi
mkdir -p "$ziel"
cd "$ziel"
kopie_sek=0
if [[ -n ${BASIS:-} ]]; then
  [[ -d $RADAR_DATA/snapshots/$BASIS/data ]] || { echo "Basis $BASIS fehlt" >&2; exit 1; }
  t0=$(date +%s)
  cp -a --reflink=auto "$RADAR_DATA/snapshots/$BASIS/data" data
  kopie_sek=$(( $(date +%s) - t0 ))
fi
ln -sfn "$osm" germany.osm.pbf
ln -sfn "$gtfs" gtfs.zip
ln -sfn "$MOTIS_DIR/tiles-profiles" tiles-profiles
ln -sfn "$MOTIS_DIR/ui" ui
cp "$repo/infra/router/config.de.yml" config.yml
if [[ -n ${ZHV_ZIP:-} ]]; then
  # DELFI liefert shapes.txt; Bahn bleibt auf OSM-Gleisen (DELFI-Bahnverläufe sind grob), Bus/Fernbus aus dem Feed
  python3 -I - config.yml <<'PY'
import sys, re
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
s = re.sub(r"(route_shapes:\n\s+mode:) missing[^\n]*", r"\1 all          # DELFI: Bahn aus OSM-Gleisen\n    clasz: { BUS: false, COACH: false }   # Busse: Verläufe aus dem Feed", s)
open(p, "w", encoding="utf-8").write(s)
PY
  grep -q "COACH: false" config.yml || { echo "config: route_shapes nicht angepasst" >&2; exit 1; }
fi
{
  echo "stand=$name"
  echo "start=$(date -Is)"
  echo "motis=$("$MOTIS_DIR/motis" --version | head -1)"
  echo "osm=$osm $(stat -c %s "$osm") Byte"
  echo "gtfs=$gtfs $(stat -c %s "$gtfs") Byte $(sha256sum "$gtfs" | cut -c1-16)"
  echo "mem_max=$IMPORT_MEM_MAX"
  echo "basis=${BASIS:--} kopie_sek=$kopie_sek"
} > messung.txt

# Fahrplan vor dem teuren Import profilieren und gegen Mindestwerte prüfen.
python3 -I "$repo/apps/worker/scripts/gtfs_profil.py" gtfs.zip --json gtfs-profil.json > /dev/null
if ! python3 -I "$repo/apps/worker/scripts/stand_pruefen.py" gtfs-profil.json ${PRUEF_OPTS:-} | tee pruefung.txt; then
  echo "pruefung=abgelehnt" >> messung.txt; echo "Fahrplan abgelehnt, kein Import" >&2; exit 2
fi
echo "pruefung=bestanden" >> messung.txt

# Unzuverlässige Bus-/Tramsteige (> 30 m neben der Haltestelle) auf die Haltestellenmitte legen (0054). Router und
# Haltestellenindex lesen danach dieselbe korrigierte gtfs.zip; die Änderungszeit des Originals bleibt erhalten
# (auto-update.sh vergleicht sie mit gtfs.de).
python3 -I "$repo/apps/worker/scripts/steige_korrigieren.py" "$gtfs" gtfs-korrigiert.zip --json steige.json ${ZHV_ZIP:+--zhv "$ZHV_ZIP"} | tee steige.txt
rm gtfs.zip && mv gtfs-korrigiert.zip gtfs.zip && touch -r "$gtfs" gtfs.zip
echo "steige=$(cat steige.txt)" >> messung.txt

# Systemspeicher alle 30 s protokollieren (zeigt Druck auf andere Dienste).
( while sleep 30; do echo "$(date +%T) $(free -m | awk '/Mem:/{print "used="$3"M avail="$7"M"} /Swap:/{print "swap="$3"M"}' | tr '\n' ' ') data=$(du -sm data 2>/dev/null | cut -f1)M"; done ) > speicher.log &
sampler=$!
trap 'kill $sampler 2>/dev/null || true' EXIT

rc=0
systemd-run $( (( EUID == 0 )) || echo --user) --scope --quiet -p MemoryMax="$IMPORT_MEM_MAX" -p MemorySwapMax=2G \
  /usr/bin/time -v -o zeit.txt "$MOTIS_DIR/motis" import > import.log 2>&1 || rc=$?

{
  echo "ende=$(date -Is)"
  echo "exit=$rc"
  grep -E 'Elapsed \(wall|Maximum resident|Exit status' zeit.txt | sed 's/^\s*//'
  echo "data_groesse=$(du -sh data | cut -f1)"
  echo "data_byte=$(du -sb data | cut -f1)"
} >> messung.txt
# Als root gestartet (z. B. Timer auf einem Coolify-Server): Stand dem Router-Benutzer geben,
# der Router schreibt Lock-Dateien in data/.
(( EUID == 0 )) && chown -R "${RADAR_UID:-1000}:${RADAR_GID:-1000}" "$ziel"
cat messung.txt
exit $rc
