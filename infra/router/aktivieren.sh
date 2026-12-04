#!/usr/bin/env bash
# Schaltet den aktiven Datenstand um und behält den vorigen für den Rücksprung.
#
#   infra/router/aktivieren.sh <stand-name>     # Stand aktivieren
#   infra/router/aktivieren.sh --zurueck        # auf den vorigen Stand zurückspringen
#
# Layout: $RADAR_DATA/aktiv -> snapshots/<neu>, $RADAR_DATA/vorher -> snapshots/<alt>
# Der Router (und später der Haltestellenindex) liest immer über "aktiv".
# Nach dem Umschalten den Router neu starten: docker compose restart router (ca. 4 s)
set -euo pipefail
RADAR_DATA=${RADAR_DATA:-$HOME/radar-data}
cd "$RADAR_DATA"

if [[ ${1:-} == --zurueck ]]; then
  [[ -L vorher ]] || { echo "kein vorheriger Stand vorhanden" >&2; exit 1; }
  alt=$(readlink aktiv)
  ln -sfn "$(readlink vorher)" aktiv.neu && mv -T aktiv.neu aktiv
  ln -sfn "$alt" vorher.neu && mv -T vorher.neu vorher
  echo "aktiv:  $(readlink aktiv)"; echo "vorher: $(readlink vorher)"
  exit 0
fi

name=${1:?Stand-Name fehlt}
[[ -d snapshots/$name/data ]] || { echo "Stand $name nicht gebaut" >&2; exit 1; }
grep -q '^exit=0$' "snapshots/$name/messung.txt" || { echo "Import von $name nicht erfolgreich" >&2; exit 1; }
if [[ -L aktiv ]]; then
  [[ $(readlink aktiv) == snapshots/$name ]] && { echo "$name ist bereits aktiv"; exit 0; }
  ln -sfn "$(readlink aktiv)" vorher.neu && mv -T vorher.neu vorher
fi
ln -sfn "snapshots/$name" aktiv.neu && mv -T aktiv.neu aktiv   # atomarer Wechsel
echo "aktiv:  $(readlink aktiv)"; echo "vorher: $(readlink vorher 2>/dev/null || echo -)"
