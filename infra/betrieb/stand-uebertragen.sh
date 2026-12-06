#!/usr/bin/env bash
# Fertigen Router-Datenstand (MOTIS) auf einen anderen Server kopieren – z. B. wenn der Ziel-Server zu wenig RAM
# für den Import hat oder der erste Stand schon woanders gebaut ist. Läuft auf der QUELLE.
#
#   infra/betrieb/stand-uebertragen.sh <ssh-ziel> [stand]
#
#   <ssh-ziel>  wie für ssh/rsync, z. B. benutzer@server oder ein Host-Eintrag aus ~/.ssh/config
#   [stand]     Standard: der aktive Stand der Quelle
# Umgebung: RADAR_DATA (Quelle, Standard ~/radar-data), ZIEL_DATA (Ziel, Standard /srv/radar-data)
#
# Kopiert OSM-Extrakt, GTFS-ZIP, MOTIS-Programm und den Stand (~31 GB, abgebrochene Übertragung setzt fort),
# legt auf dem Ziel die Links neu an und setzt dort „aktiv“, falls noch kein Stand aktiv ist.
# ZIEL_DATA muss es auf dem Ziel geben und dem ssh-Benutzer gehören.
set -euo pipefail
ziel=${1:?ssh-Ziel fehlt, z. B. benutzer@server}
RADAR_DATA=${RADAR_DATA:-$HOME/radar-data}
ZD=${ZIEL_DATA:-/srv/radar-data}
stand=${2:-$(basename "$(readlink "$RADAR_DATA/aktiv")")}
S=$RADAR_DATA/snapshots/$stand
[[ $stand =~ ^[A-Za-z0-9._-]+$ && -d $S/data ]] || { echo "Stand $stand fehlt unter $S" >&2; exit 1; }
grep -q '^exit=0$' "$S/messung.txt" || { echo "Stand $stand wurde nicht erfolgreich gebaut" >&2; exit 1; }
[[ $ZD =~ ^/[A-Za-z0-9._/-]+$ ]] || { echo "ZIEL_DATA ungültig" >&2; exit 1; }

osm=$(readlink -f "$S/germany.osm.pbf"); zip=$(readlink -f "$S/gtfs.zip")
motis=$(dirname "$(readlink -f "$S/ui")"); mv=$(basename "$motis")
echo "Stand $stand -> $ziel:$ZD ($(du -shL "$S" | cut -f1) inkl. Links)"

ssh "$ziel" "test -w '$ZD' || { echo '$ZD fehlt oder ist nicht beschreibbar' >&2; exit 1; }; mkdir -p '$ZD/downloads' '$ZD/motis/$mv' '$ZD/snapshots/$stand' '$ZD/protokoll'; df -h '$ZD' | tail -1"
r() { rsync -a --partial --info=progress2 "$@"; }
r "$osm" "$zip" "$ziel:$ZD/downloads/"
r "$motis/" "$ziel:$ZD/motis/$mv/"
r --no-links "$S/" "$ziel:$ZD/snapshots/$stand/"
ssh "$ziel" "set -e; cd '$ZD/snapshots/$stand'
  ln -sfn '$ZD/downloads/$(basename "$osm")' germany.osm.pbf
  ln -sfn '$ZD/downloads/$(basename "$zip")' gtfs.zip
  ln -sfn '$ZD/motis/$mv/tiles-profiles' tiles-profiles
  ln -sfn '$ZD/motis/$mv/ui' ui
  cd '$ZD'; [ -L aktiv ] || ln -sfn 'snapshots/$stand' aktiv
  echo \"aktiv -> \$(readlink aktiv)\"; df -h '$ZD' | tail -1"
echo "Fertig. Auf dem Ziel: ROUTER_DATA_DIR=$ZD/aktiv/data"
