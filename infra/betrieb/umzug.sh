#!/usr/bin/env bash
# Datenbankteile einer bestehenden Instanz in eine neue übernehmen (z. B. Entwicklung -> Live).
#
#   infra/betrieb/umzug.sh export-stand [stand]  > stand.sql.gz   # Haltestellenindex, Bahnsteige, Überwege, Umgebung
#   infra/betrieb/umzug.sh export-konto <email>  > konto.sql.gz   # ein Konto: Fahrten, Fortschritt, Profil, Heimathalte, Kiez
#   infra/betrieb/umzug.sh import                < datei.sql.gz   # in die Ziel-Datenbank (nach „migrate“)
#
# - export-stand ohne Namen nimmt den aktiven Stand. Der Router-Datenstand selbst (Dateien) kommt getrennt
#   (infra/betrieb/stand-uebertragen.sh oder Import auf dem Ziel); beide müssen denselben Namen haben.
# - export-konto ersetzt auf dem Ziel ein Konto mit derselben Adresse (z. B. das aus ADMIN_EMAIL) samt Daten.
#   Nicht übernommen: Sitzungen (neu anmelden), Push-Abos (je Gerät und Adresse), Freundschaften, Meldungen.
# - Beide Seiten brauchen denselben Schemastand (gleiche Version der Anwendung).
# - Die Dateien enthalten bei export-konto personenbezogene Daten: nur verschlüsselt übertragen (scp/ssh),
#   danach löschen, nie ins Repository.
#
# Datenbankzugriff wie die übrigen Betriebsskripte über RADAR_COMPOSE (infra/betrieb/host.env.example).
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
cd "$repo"
[[ -f ${RADAR_HOST_ENV:-$HOME/.config/nahverkehr-radar/host.env} ]] && . "${RADAR_HOST_ENV:-$HOME/.config/nahverkehr-radar/host.env}"
dc() { ${RADAR_COMPOSE:-docker compose} "$@"; }
DB=${UMZUG_DB:-radar}
q() { dc exec -T db psql -U radar -d "$DB" -v ON_ERROR_STOP=1 -qtAX "$@"; }

# Eine Tabelle (Spalten explizit) als COPY-Block; $2 = WHERE-Bedingung
kopie() {
  local cols
  cols=$(q -c "SELECT string_agg(quote_ident(column_name), ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '$1'")
  [[ -n $cols ]] || { echo "Tabelle $1 fehlt" >&2; exit 1; }
  echo "COPY $1 ($cols) FROM stdin;"
  q -c "COPY (SELECT $cols FROM $1 WHERE $2) TO STDOUT"
  echo '\.'
}

case ${1:-} in
  export-stand)
    s=${2:-$(q -c "SELECT name FROM snapshot WHERE status = 'aktiv'")}
    [[ $s =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Stand-Name ungültig oder kein aktiver Stand" >&2; exit 1; }
    [[ $(q -c "SELECT count(*) FROM snapshot WHERE name = '$s'") == 1 ]] || { echo "Stand $s nicht in der Datenbank" >&2; exit 1; }
    {
      echo "BEGIN;"
      echo "DELETE FROM stop WHERE snapshot = '$s'; DELETE FROM bahnsteig WHERE snapshot = '$s'; DELETE FROM snapshot WHERE name = '$s';"
      echo "TRUNCATE umgebung, ueberweg;"
      kopie snapshot "name = '$s'"
      kopie stop "snapshot = '$s'"
      kopie bahnsteig "snapshot = '$s'"
      kopie umgebung "true"
      kopie ueberweg "true"
      # wie „radar-worker aktivieren“: übernommener Stand ist aktiv, ein bisher aktiver wird „vorher“
      echo "UPDATE snapshot SET status = 'verworfen' WHERE status = 'vorher' AND name <> '$s';"
      echo "UPDATE snapshot SET status = 'vorher' WHERE status = 'aktiv' AND name <> '$s';"
      echo "UPDATE snapshot SET status = 'aktiv', aktiviert_um = now() WHERE name = '$s';"
      echo "COMMIT;"
      echo "ANALYZE snapshot; ANALYZE stop; ANALYZE bahnsteig; ANALYZE umgebung; ANALYZE ueberweg;"
    } | gzip
    echo "Stand $s exportiert" >&2
    ;;
  export-konto)
    e=$(tr '[:upper:]' '[:lower:]' <<<"${2:?E-Mail-Adresse fehlt}" | tr -d '[:space:]')
    [[ $e =~ ^[^\'\\@]+@[^\'\\@]+\.[a-z]{2,}$ ]] || { echo "Adresse ungültig" >&2; exit 1; }
    id=$(q -c "SELECT id FROM konto WHERE email = '$e'")
    [[ -n $id ]] || { echo "Kein Konto mit dieser Adresse" >&2; exit 1; }
    {
      echo "BEGIN;"
      echo "DELETE FROM konto WHERE email = '$e' OR id = '$id';"   # löscht per CASCADE auch die Daten eines vorhandenen Kontos
      kopie konto "id = '$id'"
      for t in konto_fahrt konto_spiel konto_profil konto_heimat konto_heimat_aenderung kiez_oeffentlich freund_code; do
        kopie "$t" "konto_id = '$id'"
      done
      echo "COMMIT;"
    } | gzip
    echo "Konto exportiert ($(q -c "SELECT count(*) FROM konto_fahrt WHERE konto_id = '$id'") Fahrten)" >&2
    ;;
  import)
    gzip -dcf | dc exec -T db psql -U radar -d "$DB" -v ON_ERROR_STOP=1 -q
    echo "Import fertig" >&2
    ;;
  *)
    sed -n '2,16p' "$0" >&2; exit 1 ;;
esac
