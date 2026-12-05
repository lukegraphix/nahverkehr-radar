#!/bin/sh
# Der Datenstand ist unter /data eingehängt (nur LMDB-Locks werden dort geschrieben). MOTIS liest seine
# Serverkonfiguration aus <data>/config.yml. Deshalb baut dieses Skript unter
# /run/motis ein Verzeichnis aus Links auf /data und schreibt eine eigene config.yml,
# die im Container auf allen Schnittstellen an Port 8080 lauscht (nach außen nur über Compose).
set -eu
[ -f /data/config.yml ] || { echo "kein Datenstand unter /data" >&2; exit 1; }
rm -rf /run/motis/data && mkdir -p /run/motis/data
for f in /data/*; do
  case "$(basename "$f")" in config.yml|logs) ;; *) ln -s "$f" "/run/motis/data/$(basename "$f")" ;; esac
done
mkdir -p /run/motis/data/logs
# Nur den server:-Block entfernen, egal an welcher Stelle er steht (MOTIS schreibt ihn je nach Lauf
# an den Anfang oder ans Ende – 05.12.2026: am Anfang, „bis Dateiende löschen“ entfernte die ganze Konfiguration).
awk '/^[^[:space:]#][^:]*:/ { im_server = ($0 ~ /^server:/) } !im_server' /data/config.yml > /run/motis/data/config.yml
grep -q '^timetable:' /run/motis/data/config.yml || { echo "config.yml ohne timetable – Abbruch" >&2; exit 1; }
printf 'server:\n  host: 0.0.0.0\n  port: 8080\n  web_folder: /opt/motis/ui\n' >> /run/motis/data/config.yml
exec /opt/motis/motis server -d /run/motis/data
