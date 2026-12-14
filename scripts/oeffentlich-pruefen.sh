#!/usr/bin/env bash
# Prüft, ob Betreiberdaten (eigene Domains, Hostnamen, Namen …) im öffentlichen Repo stehen.
# Die Muster liegen bewusst NICHT im Repo: .privat/sperrliste.txt (eine erweiterte Regex je Zeile, # = Kommentar)
# oder Pfad in RADAR_SPERRLISTE.
#
#   scripts/oeffentlich-pruefen.sh            # versionierte Dateien (Stand jetzt)
#   scripts/oeffentlich-pruefen.sh --verlauf  # zusätzlich die gesamte Git-Historie (nur zählen)
set -euo pipefail
cd "$(dirname "$0")/.."
liste=${RADAR_SPERRLISTE:-.privat/sperrliste.txt}
[[ -f $liste ]] || { echo "Keine Sperrliste ($liste) – nichts zu prüfen"; exit 0; }
muster=$(grep -vE '^\s*(#|$)' "$liste" | paste -sd'|')
[[ -n $muster ]] || { echo "Sperrliste leer"; exit 0; }
# Bewusst freigegebene Stellen (z. B. Demo-Link in der README): .privat/erlaubt.txt, eine feste Zeichenkette je Zeile.
# Zeilen, die eine erlaubte Zeichenkette enthalten, zählen nicht – alles andere wird weiter geprüft.
erlaubt=${RADAR_ERLAUBT:-.privat/erlaubt.txt}
treffer=$(git grep -nIiE "$muster" -- . ':!package-lock.json' || true)
if [[ -n $treffer && -f $erlaubt ]]; then
  while IFS= read -r frei; do [[ -z $frei || $frei == \#* ]] && continue; treffer=$(printf '%s\n' "$treffer" | grep -vF -- "$frei" || true); done < "$erlaubt"
fi
if [[ -n $treffer ]]; then
  echo "$treffer" | awk -F: '{print $1}' | sort | uniq -c | sort -rn
  echo "$(echo "$treffer" | wc -l) Treffer in versionierten Dateien"
  rc=1
else echo "Versionierte Dateien: keine Treffer"; rc=0; fi
if [[ ${1:-} == --verlauf ]]; then
  n=$(git log --all -E -G "$muster" --format='%H' | wc -l)
  echo "Git-Historie: $n Commits enthalten Treffer"
fi
exit $rc
