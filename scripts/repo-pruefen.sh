#!/usr/bin/env bash
# Prüft den Repository-Inhalt vor Commit/Release und in der CI:
#  1. keine privaten oder betriebsbezogenen Dateien (Umgebungsdateien, Schlüssel, Datenbank-Dumps, lokale Werkzeugdateien),
#  2. keine typischen Geheimnisse (private Schlüssel, Zugangstokens),
#  3. alle relativen Links in Markdown-Dateien zeigen auf vorhandene Dateien.
# Ergänzend prüft scripts/oeffentlich-pruefen.sh gegen eine eigene, nicht versionierte Sperrliste.
set -euo pipefail
cd "$(dirname "$0")/.."
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then dateien=$(git ls-files --cached --others --exclude-standard)
else dateien=$(find . -type f -not -path '*/node_modules/*' -not -path './apps/web/dist/*' | sed 's#^\./##'); fi
fehler=0
verboten='(^|/)\.env$|(^|/)\.env\.[^/]*$|^\.privat/|(^|/)CLAUDE(\.local)?\.md$|^\.claude/|\.(pem|key|p12|dump|bundle|pbf|sqlite)$|(^|/)id_(rsa|ed25519)[^/]*$'
treffer=$(printf '%s\n' "$dateien" | grep -E "$verboten" | grep -vE '(^|/)\.env\.example$' || true)
if [[ -n $treffer ]]; then echo "Nicht erlaubte Dateien:"; echo "$treffer"; fehler=1; fi
geheim='-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}'
treffer=$(printf '%s\n' "$dateien" | grep -vE '^package-lock\.json$|^scripts/repo-pruefen\.sh$' | tr '\n' '\0' | xargs -0 grep -lIE -- "$geheim" 2>/dev/null || true)
if [[ -n $treffer ]]; then echo "Mögliche Geheimnisse in:"; echo "$treffer"; fehler=1; fi
# Ohne Host-Node (Entwicklungsrechner) im Container; die Dateiliste oben braucht git und läuft daher auf dem Host.
if command -v node >/dev/null; then node scripts/links-pruefen.mjs || fehler=1; else scripts/node.sh node scripts/links-pruefen.mjs || fehler=1; fi
[[ $fehler == 0 ]] && echo "Repository-Prüfung: in Ordnung"
exit $fehler
