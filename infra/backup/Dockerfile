# Datenbanksicherung: gleiche PostgreSQL-Version wie der db-Dienst, damit pg_dump passt.
FROM postgis/postgis:17-3.5
RUN mkdir -p /backups && chown postgres:postgres /backups
COPY --chmod=755 sichern.sh /usr/local/bin/radar-sichern
USER postgres
ENTRYPOINT ["/usr/local/bin/radar-sichern"]
