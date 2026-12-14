# Kurzanleitung neu aufnehmen

Die Videos unter `apps/web/public/anleitung/` sind echte Bildschirmaufnahmen der App (Playwright, großes iPhone im App-Modus 430×932, hell, Leipzig Augustusplatz). Ausnahme: `naehe` zeigt Leipzig Hbf mit S-Bahn-Filter und Bahnhofsansicht (Nachtrag).

1. API im Aufnahmemodus: `SMTP_HOST= SMTP_URL=smtp://mailpit:1025 ACCESS_MODE=offen docker compose up -d --build api`
2. Demo-Einladungen für `demo.anna@beispiel.de` und `demo.ben@beispiel.de` (`radar-worker einladung --email …`), Codes als `einl-<adresse>.txt` neben das Skript legen.
3. Für „bewerten“ vorher eine Demo-Meldung (Anna) auf allen Fahrten am Ort anlegen.
4. Aufnehmen: `docker run --rm --network host --ipc host --user 1000:1000 -e HOME=/tmp -v <dir>:/s -w /s mcr.microsoft.com/playwright:v1.65.2-noble node video/aufnahme.cjs [szene]`
5. Umwandeln (Debian + ffmpeg): Zuschnitt `crop=430:932:0:0`, 20 fps, H.264 CRF 30 `-tune animation` (`.mp4`, faststart), VP9 CRF 42 (`.webm`), Vorschaubild bei 2,2 s (`.jpg`).
6. Danach Demo-Konten löschen (Meldungen fallen per CASCADE weg), `docker compose up -d api` (Einladungsmodus, echtes SMTP).
