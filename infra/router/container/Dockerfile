# MOTIS-Router, gepinnt auf das beim Deutschlandimport gemessene Release.
FROM debian:bookworm-slim AS download
ARG MOTIS_VERSION=v2.11.4
ARG MOTIS_SHA256=b521bb29c961a3b994ff4dac663778ba64fee7b4cfaf3f2b20ff1d5e1d15e0dc
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl bzip2 \
 && curl -fsSL -o /tmp/motis.tar.bz2 "https://github.com/motis-project/motis/releases/download/${MOTIS_VERSION}/motis-linux-amd64.tar.bz2" \
 && echo "${MOTIS_SHA256}  /tmp/motis.tar.bz2" | sha256sum -c - \
 && mkdir /opt/motis && tar xjf /tmp/motis.tar.bz2 -C /opt/motis && chmod -R a+rX /opt/motis

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
COPY --from=download /opt/motis /opt/motis
COPY --chmod=755 entrypoint.sh /usr/local/bin/router-entrypoint
RUN mkdir -p /run/motis && chmod 1777 /run/motis
WORKDIR /opt/motis
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s CMD curl -fsS "http://127.0.0.1:8080/api/v1/geocode?text=Berlin" | grep -q "\"name\"" || exit 1
ENTRYPOINT ["/usr/local/bin/router-entrypoint"]
