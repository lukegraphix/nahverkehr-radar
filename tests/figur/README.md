# Browserabnahme für Figur und Outfits

Voraussetzungen sind Node 24, Python mit Playwright, Chromium und eine **leere, lokale PostgreSQL-Testdatenbank**. Die Fixture legt Konten unter `example.org` an. Chromium aus Playwright oder einen vorhandenen Chromium mit `RADAR_CHROMIUM=/pfad/zu/chromium` verwenden. Die Kommandos gelten von der Repo-Wurzel aus.

```bash
npm ci
npm run typecheck
npm test
npm run build:web
python -m pip install playwright
python -m playwright install chromium
```

Drei kleine Server in getrennten lokalen Terminals starten:

```bash
RADAR_FIGUR_TEST_DATABASE_URL=postgres://USER:PASS@127.0.0.1:5432/LEERE_TEST_DB \
  node --import tsx tests/figur/server.mjs
```

```bash
npx vite preview --host 127.0.0.1 --port 4300 --strictPort apps/web --config apps/web/vite.config.ts
```

```bash
npx vite --host 127.0.0.1 --port 4302 --strictPort apps/web --config apps/web/vite.config.ts
```

Dann die Abnahme ausführen:

```bash
python tests/figur/browser.py
```

`RADAR_FIGUR_TEST_OUTPUT` bestimmt das Ausgabeverzeichnis. Die Konto- und Outfit-Routen sowie das Speichermodell sind echt. Mail wird für den Login in einem lokalen Test-Endpunkt aufgefangen. Die Karten-Fixture liefert leere Vektorkacheln, sodass für diesen Test kein Router und keine Fahrplandaten benötigt werden. Die Fixture ausschließlich lokal binden. Für einen erneuten vollständigen Lauf eine frische Datenbank verwenden.

Für den zusätzlichen Bildvergleich zum öffentlichen Ausgangsstand die Originaldatei unter einem temporären Namen neben dem aktuellen Renderer ablegen, danach wieder entfernen:

```bash
git show bc06fef:apps/web/src/figur.ts > apps/web/src/figur-baseline.tmp.ts
RADAR_FIGUR_BASELINE=1 python tests/figur/browser.py
rm apps/web/src/figur-baseline.tmp.ts
```

Für die optionalen Bildvergleiche die erste bzw. zweite Figuren-ZIP in separaten Referenz-Worktrees anwenden. Aus dem jeweiligen Worktree drei Dateien in das aktuelle `apps/web/src` kopieren. Für den Vergleich mit Version 1 steht unten `VARIANTE=hut`. Für Version 2 und den Cowboyhut steht dort `VARIANTE=cowboy`.

```bash
QUELLE=/pfad/zum/referenz-worktree/apps/web/src
VARIANTE=cowboy
cp "$QUELLE/hute.ts" "apps/web/src/hute-$VARIANTE-baseline.tmp.ts"
cp "$QUELLE/figur-hutprofil.ts" "apps/web/src/hutprofil-$VARIANTE-baseline.tmp.ts"
sed -e "s|./figur-hutprofil.ts|./hutprofil-$VARIANTE-baseline.tmp.ts|" \
    -e "s|./hute.ts|./hute-$VARIANTE-baseline.tmp.ts|" \
    "$QUELLE/figur.ts" > "apps/web/src/figur-$VARIANTE-baseline.tmp.ts"
```

Den Browserlauf für Version 1 mit `RADAR_HUT_BASELINE=1` oder für Version 2 mit `RADAR_COWBOY_BASELINE=1` starten. Danach die drei temporären Dateien der jeweiligen Variante entfernen.

Die Accessoire-Prüfung kontrolliert die sechs Umhänge mit einfarbigem Schal und Fanschal sowie ohne Antenne und mit zwei Ausbaustufen. Die Animationen werden im Browser angehalten und zu mehreren Zeitpunkten ausgewertet. Für die Ballonschnur wird dabei der Bildschirmabstand vom Schnuransatz zum Mittelpunkt der Hand gemessen. Der mobile Browserlauf legt Umhang und Herzballon über das Inventar an.
