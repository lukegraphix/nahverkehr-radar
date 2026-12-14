#!/usr/bin/env bash
# Gemeinsame Kartendaten: Wegenetz (data/osr) und Kartenkacheln (data/tiles) hängen nur an der OSM-Karte, nicht
# am Fahrplan. Zwischen dem aktiven und dem vorherigen Stand sind sie bei gleicher Karte Byte für Byte gleich (~12 GB).
# Dieses Skript ersetzt im VORHERIGEN Stand jede Datei, die mit der Datei des aktiven Stands Byte für Byte übereinstimmt
# (cmp), durch einen Hardlink auf die aktive Datei. Abweichende Dateien bleiben unangetastet. Der laufende Router
# (aktiver Stand) wird nicht berührt; ein Rücksprung auf den vorherigen Stand liest dieselben, identischen Daten.
# Neue Importe kopieren ihre Basis weiterhin vollständig (cp -a); geteilt wird erst nach erfolgreichem Umschalten.
#   RADAR_DATA=/srv/radar-data infra/router/kartendaten-teilen.sh
set -euo pipefail
D=${RADAR_DATA:?RADAR_DATA fehlt}
aktiv=$(readlink -f "$D/aktiv"); vorher=$(readlink -f "$D/vorher" 2>/dev/null || true)
[[ -d $aktiv/data && -n $vorher && -d $vorher/data && $aktiv != "$vorher" ]] || { echo "Kartendaten teilen: kein vorheriger Stand – nichts zu tun"; exit 0; }
geteilt=0; anders=0; bytes=0
for teil in osr tiles; do
  [[ -d $aktiv/data/$teil && -d $vorher/data/$teil ]] || continue
  while IFS= read -r -d '' a; do
    rel=${a#"$aktiv/data/"}; v="$vorher/data/$rel"
    [[ $rel == *-lock ]] && continue
    [[ -f $v && ! -L $v ]] || continue
    [[ $(stat -c %i "$a") == "$(stat -c %i "$v")" ]] && continue   # schon geteilt
    if [[ $(stat -c %s "$a") == "$(stat -c %s "$v")" ]] && cmp -s "$a" "$v"; then
      groesse=$(stat -c %s "$v")
      ln -f "$a" "$v.teilen" && mv -f "$v.teilen" "$v"   # atomar ersetzen
      geteilt=$((geteilt + 1)); bytes=$((bytes + groesse))
    else
      anders=$((anders + 1))
    fi
  done < <(find "$aktiv/data/$teil" -type f -print0)
done
echo "Kartendaten teilen: $geteilt Dateien geteilt ($((bytes / 1024 / 1024 / 1024)) GB frei), $anders abweichend und getrennt gelassen ($(basename "$vorher") → $(basename "$aktiv"))"
